// Role: freeze one generated kernel into the store snapshot the local provider proposes against, the
//   generic analogue of build/vendor-snapshot.mjs but scoped to a single kernel. It runs the kernel's own
//   builder (build/<id>-build.mjs), takes the already-gated state and the source and kind tables the
//   builder produced, and serializes them as { state, sources, kinds }. The self-contained kernel file
//   inlines this so the same real gate runs in-page over exactly the claims the kernel grounded.
// Contract: `node build/vendor-kernel.mjs <id> [--root DIR]` imports DIR/build/<id>-build.mjs (DIR defaults
//   to this tree), calls buildKernel(), and writes DIR/vendor/<id>/kernel-snapshot.json. --root lets a kernel
//   repository that pins epistack run this from vendor/epistack/build/. vendorKernel(id, root) is exported.
// Invariant: this changes no kernel data and no grade; it serializes the store the builder already
//   grounded. Deterministic: the same corpus produces the same bytes. Scoped to one kernel, not the
//   federation.
"use strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export async function vendorKernel(id, root = ROOT) {
  const buildMod = await import(pathToFileURL(join(root, "build", `${id}-build.mjs`)).href);
  const { state, tables } = buildMod.buildKernel();

  const sources = [...tables.sourceTable.byId.values()]
    .map((s) => ({ source_id: s.source_id, source_class: s.source_class, description: s.description }))
    .sort((a, b) => (a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : 0));
  const kinds = [...tables.kindTable.byKind.entries()]
    .map(([kind, row]) => ({ kind, ceiling: row.ceiling }))
    .sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));

  const snapshot = { state, sources, kinds };
  const dir = join(root, "vendor", id);
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, "kernel-snapshot.json");
  writeFileSync(dest, JSON.stringify(snapshot));
  return { dest, snapshot };
}

if (process.argv[1] && process.argv[1].endsWith("vendor-kernel.mjs")) {
  const id = process.argv[2], ri = process.argv.indexOf("--root");
  if (!id || id.startsWith("--")) { console.error("usage: node build/vendor-kernel.mjs <id> [--root DIR]"); process.exit(1); }
  const { dest, snapshot } = await vendorKernel(id, ri > 0 ? resolve(process.argv[ri + 1]) : ROOT);
  const s = snapshot.state;
  console.log(`wrote ${dest} (${JSON.stringify(snapshot).length} bytes): ${s.entries.length} claims, ${s.links.length} links, ${snapshot.sources.length} sources, ${snapshot.kinds.length} kinds, state ${s.state_hash.slice(0, 16)}`);
}
