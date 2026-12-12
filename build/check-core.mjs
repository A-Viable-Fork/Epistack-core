// Role: this repository's gate. Holds the copied files to DERIVATION.json, runs the scaffolder on its examples,
//   emits a snapshot from the generated kernel and loads it through the API, so the parts a kernel pins work here.
// Contract: `node build/check-core.mjs [--anchor DIR]` exits non-zero on any failure. With --anchor, DIR is an
//   EpiStack clone, and every copied file is compared with the file at the recorded commit there.
// Invariant: read-only on this tree; the scaffolder runs in a temporary copy. The in-tree hash check is a
//   tripwire; the anchored run against EpiStack is the authority.
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); else console.log(`  ok   ${m}`); };
const sha = (b) => createHash("sha256").update(b).digest("hex");

console.log("[1] the copied files match DERIVATION.json");
const rec = JSON.parse(readFileSync(join(ROOT, "DERIVATION.json"), "utf8"));
ok(/^[0-9a-f]{40}$/.test(rec.commit_hash), "the record names a full commit");
const walk = (d) => statSync(d).isDirectory() ? readdirSync(d).flatMap((n) => walk(join(d, n))) : [d];
const present = rec.paths.flatMap((p) => (existsSync(join(ROOT, p)) ? walk(join(ROOT, p)) : [])).map((f) => relative(ROOT, f).split("\\").join("/"));
const unlisted = present.filter((f) => !(f in rec.files));
ok(unlisted.length === 0, `no unlisted file under a copied path${unlisted.length ? ": " + unlisted.join(", ") : ""}`);
const bad = Object.entries(rec.files).filter(([f, h]) => !existsSync(join(ROOT, f)) || sha(readFileSync(join(ROOT, f))) !== h).map(([f]) => f);
ok(bad.length === 0, `all ${Object.keys(rec.files).length} copied files present and unedited${bad.length ? "; differ: " + bad.join(", ") : ""}`);
const ai = process.argv.indexOf("--anchor");
if (ai > 0) {
  const clone = resolve(process.argv[ai + 1]);
  const off = Object.entries(rec.files).filter(([f, h]) => {
    try { return sha(execFileSync("git", ["show", `${rec.commit_hash}:${f}`], { cwd: clone, maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] })) !== h; } catch { return true; }
  }).map(([f]) => f);
  ok(off.length === 0, `anchored: every copied file equals EpiStack's at ${rec.commit_hash.slice(0, 7)}${off.length ? "; differ: " + off.join(", ") : ""}`);
}

const tmp = mkdtempSync(join(tmpdir(), "epistack-core-"));
try {
  const t = join(tmp, "core");
  cpSync(ROOT, t, { recursive: true, filter: (s) => !s.includes(`${join(ROOT, ".git")}`) });
  const node = (...x) => spawnSync(process.execPath, x, { cwd: t, encoding: "utf8" });

  console.log("[2] the scaffolder makes a kernel from a config, and refuses a broken one");
  ok(node("scaffolder/new-kernel.mjs", "scaffolder/examples/valid-empty.json").status === 0, "valid-empty scaffolds a kernel whose generated check passes");
  ok(node("scaffolder/new-kernel.mjs", "scaffolder/examples/broken-source-class.json", "--clean").status !== 0, "a config with an unknown source class fails its check");
  ok(node("scaffolder/new-kernel.mjs", "scaffolder/examples/broken-unadopted-hash.json", "--clean").status !== 0, "a config adopting an unknown kind fails its check");

  console.log("[3] the generated kernel emits a snapshot that names its gate and loads through the API");
  const id = JSON.parse(readFileSync(join(t, "scaffolder/examples/valid-empty.json"), "utf8")).kernel_id;
  const out = join(tmp, `${id}.snapshot.json`);
  ok(node("build/emit-snapshot.mjs", id, out).status === 0, `emit-snapshot writes ${id}.snapshot.json`);
  const snap = JSON.parse(readFileSync(out, "utf8"));
  const { verifySnapshot, verifyGate } = await import(pathToFileURL(join(t, "build", "emit-snapshot.mjs")).href);
  ok(verifySnapshot(snap).ok, "its snapshot_hash verifies against its content");
  ok(verifyGate(snap, ROOT).ok, "its gate record names this repository's kernel/");
  const { createLocalProvider } = await import(pathToFileURL(join(t, "api", "providers", "local-provider.mjs")).href);
  const { createClientApi } = await import(pathToFileURL(join(t, "api", "client-api.mjs")).href);
  const api = createClientApi(createLocalProvider(snap));
  const r = api.propose({ statement: "a claim proposed against the generated kernel", kind: "measurement" });
  ok(r && typeof r.decision === "string" && typeof r.certificate_hash === "string", `a proposal runs the real gate and returns a receipt (decision ${r && r.decision})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

for (const f of fails) console.log(`  FAIL ${f}`);
console.log(`check-core: ${fails.length ? "FAIL" : "PASS"}`);
process.exit(fails.length ? 1 : 0);
