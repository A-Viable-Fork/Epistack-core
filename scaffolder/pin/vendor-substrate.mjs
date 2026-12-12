// Role: pins EpiStack in a kernel repository. Copy it to that repository's build/; it vendors epistack's
//   kernel/ and LICENSE into vendor/epistack/ from a clean clone at one commit and writes substrate.lock.json.
// Contract: `node build/vendor-substrate.mjs --from DIR [--upstream OWNER/REPO] [--with-emit]`, DIR an EpiStack
//   clone (or fork) at the commit to pin. Replaces vendor/epistack/, records upstream, commit, date and a sha256
//   per file. --upstream defaults to DIR's origin. --with-emit adds build/emit-snapshot.mjs and vendor-kernel.mjs.
// Invariant: refuses a dirty kernel/ or LICENSE at DIR and writes nothing, so a lock always names a commit
//   that holds exactly its files. Taken from Lineage and Geist (byte-identical there), upstream made a flag.
import { cpSync, rmSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const a = process.argv.slice(2), arg = (k) => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1]; };
if (!arg("--from")) { console.log("usage: node build/vendor-substrate.mjs --from EPISTACK_CLONE [--upstream OWNER/REPO]"); process.exit(1); }
const from = resolve(arg("--from"));
const git = (...x) => execFileSync("git", x, { cwd: from, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
const EMIT = a.includes("--with-emit") ? ["build/emit-snapshot.mjs", "build/vendor-kernel.mjs"] : [];
if (git("status", "--porcelain", "kernel", "LICENSE", ...EMIT)) { console.log("kernel/, LICENSE or an emit file has uncommitted changes at the source"); process.exit(1); }
const commit = git("rev-parse", "HEAD");
function upstream() {
  let slug = arg("--upstream");
  if (!slug) { try { slug = git("remote", "get-url", "origin").replace(/\.git$/, "").split(/[/:]/).slice(-2).join("/"); } catch { slug = null; } }
  if (!slug || !/^[\w.-]+\/[\w.-]+$/.test(slug)) return { owner: null, repo: null, url: null };
  const [owner, repo] = slug.split("/");
  return { owner, repo, url: `https://github.com/${owner}/${repo}.git` };
}
const dest = join(ROOT, "vendor", "epistack");
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(join(from, "kernel"), join(dest, "kernel"), { recursive: true });
cpSync(join(from, "LICENSE"), join(dest, "LICENSE"));
for (const f of EMIT) { mkdirSync(join(dest, "build"), { recursive: true }); cpSync(join(from, f), join(dest, f)); }
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const files = Object.fromEntries(walk(dest).map((p) => [relative(dest, p).split("\\").join("/"), sha(p)]).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
const lock = {
  _comment: "Pins the EpiStack substrate vendored in vendor/epistack/. Written by build/vendor-substrate.mjs; verified by build/check-substrate.mjs on every gate run. Never edit vendor/epistack/ by hand: a change goes upstream, then this repository re-vendors in its own commit.",
  upstream: upstream(),
  commit_hash: commit,
  acquisition_date: new Date().toISOString().slice(0, 10),
  provisional: false,
  repin_obligation: "None standing.",
  licence: "Apache-2.0 for kernel/ (epistack LICENSING.md at this commit); the text is vendor/epistack/LICENSE.",
  extraction: { method: `copy of kernel/ and LICENSE${EMIT.length ? " and the snapshot emitter" : ""} by build/vendor-substrate.mjs`, vendor_root: "vendor/epistack/" },
  extracted_files: files,
  divergences: [],
};
writeFileSync(join(ROOT, "substrate.lock.json"), JSON.stringify(lock, null, 2) + "\n");
console.log(`vendored epistack ${commit.slice(0, 7)}, ${Object.keys(files).length} files`);
