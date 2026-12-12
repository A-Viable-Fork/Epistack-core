// Role: verifies the vendored EpiStack substrate against substrate.lock.json: every locked file present with
//   its hash, and no unlisted file under vendor/epistack/.
// Contract: `node build/check-substrate.mjs`; exit 0 PASS, 1 FAIL. With `--anchor DIR` (an EpiStack clone) it
//   also compares each locked hash with the file at the locked commit in that clone, the outside anchor.
// Invariant: read-only. An in-tree check of its own copy is a tripwire; the anchor run is the authority.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lock = JSON.parse(readFileSync(join(ROOT, "substrate.lock.json"), "utf8"));
const dest = join(ROOT, lock.extraction.vendor_root);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const fails = [];
if (!/^[0-9a-f]{40}$/.test(lock.commit_hash)) fails.push("substrate.lock.json: commit_hash is not a full commit id");
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const present = existsSync(dest) ? walk(dest).map((p) => relative(dest, p).split("\\").join("/")) : [];
for (const f of present) if (!(f in lock.extracted_files)) fails.push(`vendor: ${f} is not in the lock`);
for (const [f, h] of Object.entries(lock.extracted_files)) {
  const p = join(dest, f);
  if (!existsSync(p)) fails.push(`vendor: ${f} is locked but missing`);
  else if (sha(readFileSync(p)) !== h) fails.push(`vendor: ${f} differs from the lock (a local edit; change it upstream and re-vendor)`);
}
const ai = process.argv.indexOf("--anchor");
if (ai > 0) {
  const clone = resolve(process.argv[ai + 1]);
  for (const [f, h] of Object.entries(lock.extracted_files)) {
    let b; try { b = execFileSync("git", ["show", `${lock.commit_hash}:${f}`], { cwd: clone, maxBuffer: 1 << 26 }); } catch { fails.push(`anchor: ${f} absent at ${lock.commit_hash.slice(0, 7)}`); continue; }
    if (sha(b) !== h) fails.push(`anchor: ${f} at ${lock.commit_hash.slice(0, 7)} differs from the lock`);
  }
}
for (const f of fails) console.log(`  ${f}`);
console.log(`substrate: ${fails.length ? "FAIL" : "PASS"}, epistack ${lock.commit_hash.slice(0, 7)}, ${Object.keys(lock.extracted_files).length} files${ai > 0 ? ", anchored" : ""}`);
process.exit(fails.length ? 1 : 0);
