// Role: derives this repository from an EpiStack clone: copies the listed paths at one clean commit and writes
//   DERIVATION.json, the record of what came from where, with a sha256 per copied file.
// Contract: `node build/rederive.mjs --from DIR`, DIR an EpiStack clone at the commit to derive from. Replaces
//   every listed path here and rewrites DERIVATION.json; files written in this repository (README, docs/,
//   build/check-core.mjs, this file) are not listed and are left alone.
// Invariant: refuses a source whose listed paths have uncommitted changes, and writes nothing then, so the
//   record always names a commit that holds exactly the copied bytes. Nothing is edited after copying.
import { cpSync, rmSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// what a kernel pins: the gate and its schema, the typed API, the scaffolder and the pin tools, the shared
// kinds the scaffolder adopts by hash, the snapshot emitter, the two specifications, and the license texts.
export const PATHS = [
  "kernel", "api",
  "scaffolder/new-kernel.mjs", "scaffolder/kernel-config.schema.json", "scaffolder/pin",
  "scaffolder/examples/valid-empty.json", "scaffolder/examples/broken-source-class.json", "scaffolder/examples/broken-unadopted-hash.json",
  "corpora/_shared/common-types.js", "corpora/LICENSE",
  "build/emit-snapshot.mjs", "build/vendor-kernel.mjs",
  "docs/protocol-spec.md", "docs/api.md",
  "LICENSE", "LICENSE-CC-BY.txt", "LICENSE-CC0.txt",
];

const a = process.argv.slice(2), i = a.indexOf("--from");
if (process.argv[1] && process.argv[1].endsWith("rederive.mjs")) {
  if (i < 0) { console.log("usage: node build/rederive.mjs --from EPISTACK_CLONE"); process.exit(1); }
  const from = resolve(a[i + 1]);
  const git = (...x) => execFileSync("git", x, { cwd: from, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  if (git("status", "--porcelain", "--", ...PATHS)) { console.log("a listed path has uncommitted changes at the source"); process.exit(1); }
  const commit = git("rev-parse", "HEAD");
  for (const p of PATHS) {
    if (!existsSync(join(from, p))) { console.log(`${p} is absent at the source`); process.exit(1); }
  }
  for (const p of PATHS) {
    rmSync(join(ROOT, p), { recursive: true, force: true });
    mkdirSync(dirname(join(ROOT, p)), { recursive: true });
    cpSync(join(from, p), join(ROOT, p), { recursive: true });
  }
  const walk = (d) => statSync(d).isDirectory() ? readdirSync(d).flatMap((n) => walk(join(d, n))) : [d];
  const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const files = Object.fromEntries(PATHS.flatMap((p) => walk(join(ROOT, p))).map((f) => [relative(ROOT, f).split("\\").join("/"), sha(f)]).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
  const record = {
    _comment: "What this repository copied from EpiStack, and from which commit. Written by build/rederive.mjs; held by build/check-core.mjs. A change to a listed file goes to EpiStack first, then this repository rederives in its own commit.",
    source: { owner: "A-Viable-Fork", repo: "epistack", url: "https://github.com/A-Viable-Fork/epistack.git" },
    commit_hash: commit,
    derived_on: new Date().toISOString().slice(0, 10),
    paths: PATHS,
    files,
  };
  writeFileSync(join(ROOT, "DERIVATION.json"), JSON.stringify(record, null, 2) + "\n");
  console.log(`derived from epistack ${commit.slice(0, 7)}: ${Object.keys(files).length} files`);
}
