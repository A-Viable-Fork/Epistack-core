// Role: the standalone snapshot emit. Writes the kernel snapshot { state, sources, kinds } that
//   vendor-kernel.mjs stages, as a fetchable <id>.snapshot.json, so a fat client runs the REAL gate on
//   device through createLocalProvider. Touches no gate, grounding or crossing; reimplements no staging.
// Contract: `node build/emit-snapshot.mjs <id> [outfile] [--root DIR]` writes { kernel_id, snapshot_hash, gate,
//   state, sources, kinds }; DIR holds build/<id>-build.mjs (default this tree). emitSnapshot(id, outfile, root). gate is
//   gateIdentity(): { kernel_hash, kernel_files, commit }; kernel_hash is sha256 over every kernel/ file's
//   path and content hash, sorted by path; commit is HEAD when kernel/ is clean, else null.
// Invariant: the staged object is vendor-kernel's, unchanged; snapshot_hash is the one named hash over
//   { state, sources, kinds }, so a mutated snapshot fails verification. gate sits beside the hashed
//   content, never inside it, so adding it moved no snapshot_hash; verifyGate(parsed, root) recomputes
//   kernel_hash from a kernel/ tree, so a fork that changes its gate shows a new hash. A staged object
//   whose shape differs from the local provider's expected one stops and reports, never adapts.
"use strict";
import { writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve, sep } from "node:path";
import { vendorKernel } from "./vendor-kernel.mjs";
import { hashOf } from "../kernel/schema/canonical.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// the local provider consumes exactly these three fields (api/providers/local-provider.mjs); if the
// staged object grows or drops one, the snapshot would not load, so this is a stop-and-report gate.
const EXPECTED_FIELDS = ["state", "sources", "kinds"];

// every file under <root>/kernel/, as { path, sha256 } with "/" separators, sorted by path.
function kernelFiles(root) {
  const base = join(root, "kernel");
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push({ path: relative(root, p).split(sep).join("/"), sha256: createHash("sha256").update(readFileSync(p)).digest("hex") });
    }
  };
  walk(base);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// the gate's identity: one sha256 over "path<TAB>sha256<LF>" for every kernel file, so two repositories
// holding byte-identical kernels report the same hash whatever their commits.
export function gateIdentity(root = ROOT) {
  const files = kernelFiles(root);
  const kernel_hash = createHash("sha256").update(files.map((f) => `${f.path}\t${f.sha256}\n`).join("")).digest("hex");
  let commit = null;
  try {
    const dirty = execFileSync("git", ["-C", root, "status", "--porcelain", "--", "kernel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (!dirty) commit = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { commit = null; }
  return { kernel_hash, kernel_files: files.length, commit };
}

// does a parsed snapshot name the gate held in <root>/kernel/? Checks kernel_hash only: the commit is
// where the bytes were read, and differs between repositories that hold the same gate.
export function verifyGate(parsed, root = ROOT) {
  if (!parsed || !parsed.gate || typeof parsed.gate.kernel_hash !== "string") return { ok: false, reason: "no gate record" };
  const local = gateIdentity(root).kernel_hash;
  return { ok: local === parsed.gate.kernel_hash, local, stored: parsed.gate.kernel_hash };
}

export async function emitSnapshot(id, outfile, root = ROOT) {
  const { snapshot } = await vendorKernel(id, root); // vendor-kernel's staged { state, sources, kinds }
  const keys = Object.keys(snapshot).sort();
  const expected = EXPECTED_FIELDS.slice().sort();
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i]))
    throw new Error(`emit-snapshot: vendor-kernel staged { ${keys.join(", ")} }, but the local provider expects { ${EXPECTED_FIELDS.join(", ")} }; stopping rather than adapting`);

  const content = { state: snapshot.state, sources: snapshot.sources, kinds: snapshot.kinds };
  const snapshot_hash = hashOf(content); // the one named hash over the canonical content
  const out = { kernel_id: id, snapshot_hash, gate: gateIdentity(ROOT), ...content }; // the gate this emitter runs
  const dest = outfile || join(root, `${id}.snapshot.json`); // outfile as given (cwd-relative), else root/<id>.snapshot.json
  writeFileSync(dest, JSON.stringify(out));
  return { dest, snapshot: out, kernel_id: id, snapshot_hash };
}

// verify a parsed snapshot's hash against its content (the check-6 property, also usable by a client).
export function verifySnapshot(parsed) {
  if (!parsed || typeof parsed.snapshot_hash !== "string") return { ok: false, reason: "no snapshot_hash" };
  const recomputed = hashOf({ state: parsed.state, sources: parsed.sources, kinds: parsed.kinds });
  return { ok: recomputed === parsed.snapshot_hash, recomputed, stored: parsed.snapshot_hash };
}

if (process.argv[1] && process.argv[1].endsWith("emit-snapshot.mjs")) {
  const a = process.argv.slice(2), ri = a.indexOf("--root");
  const root = ri >= 0 ? resolve(a[ri + 1]) : ROOT;
  const pos = a.filter((x, i) => i !== ri && i !== ri + 1 || ri < 0);
  const id = pos[0];
  if (!id) { console.error("usage: node build/emit-snapshot.mjs <id> [outfile] [--root DIR]"); process.exit(1); }
  const { dest, snapshot, snapshot_hash } = await emitSnapshot(id, pos[1], root);
  const s = snapshot.state;
  console.log(`wrote ${dest} (${JSON.stringify(snapshot).length} bytes): ${s.entries.length} claims, ${s.links.length} links, ${snapshot.sources.length} sources, ${snapshot.kinds.length} kinds, snapshot_hash ${snapshot_hash.slice(0, 16)}, gate ${snapshot.gate.kernel_hash.slice(0, 16)}`);
}
