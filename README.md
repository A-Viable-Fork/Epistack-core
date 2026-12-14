# EpiStack core

This is the part of [EpiStack](https://github.com/A-Viable-Fork/epistack) that a kernel builds on: the gate that admits a claim only when it grounds, the schema and grading it runs on, the typed API over it, the scaffolder that turns a config into a working kernel, the tools that pin all of this into a kernel's own repository, and the emitter that writes a kernel as one static snapshot file.

<!-- layers:begin -->
## Where this fits

Epistack-core is the minimal part of a claim protocol that a new knowledge base pins: the gate, the schema and grading, a typed API and a scaffolder. Anyone starting a typed claim graph for their own domain copies it at an exact commit, and every snapshot they publish names the gate that produced it, so others can check it with the same bytes. It builds on a claim protocol ([epistack](https://github.com/A-Viable-Fork/epistack)).
<!-- layers:end -->

A kernel is a typed claim graph for one domain: its kinds, the ceiling each kind may reach, its sources, and the claims it admits. Every kernel built on this core runs the same gate, so a snapshot from any of them can be checked by anyone holding the same gate bytes.

## Pin it to build a kernel; fork it to change EpiStack

To build a kernel, pin this core in your own repository. Your repository holds your corpus and your builder; `vendor/epistack/` holds an exact copy of the gate at one commit, recorded with a sha256 per file in `substrate.lock.json`. You never edit that copy. When the gate changes upstream, you re-pin in a commit of your own and your check tells you what moved.

Fork this repository only to change EpiStack itself: the gate, the schema, the grading, the API. A change like that belongs upstream, and a kernel built on a fork shows a different `kernel_hash` in every snapshot it writes, so nobody mistakes it for the shared gate.

`docs/pin-and-fork.md` walks through both.

## Two worked examples

**Scaffold a kernel from a config.** A config names the kinds a new kernel adopts and the sources it accepts:

```json
{
  "kernel_id": "demo-empty",
  "adopted_type_hashes": ["measurement", "forum"],
  "local_kinds": [],
  "sources": [
    { "source_id": "src:demo-a", "source_class": "peer-reviewed", "description": "a demo peer-reviewed source" },
    { "source_id": "src:demo-b", "source_class": "dataset", "description": "a demo dataset" }
  ],
  "time_lock": { "setting": "light" }
}
```

```
$ node scaffolder/new-kernel.mjs scaffolder/examples/valid-empty.json --clean
[1] every adopted kind is in the shared subtree and its pinned hash matches
  ok   adopts common kind 'measurement', which is present in the shared subtree
  ok   the pinned hash for 'measurement' still matches the shared subtree
  ...
[2] the source table and kind table build, and the gate accepts the empty store
  ok   the kernel builds: source table, kind table, and the empty store all valid
  ok   the empty kernel has zero claims (got 0)
  ok   the empty contribution is accepted by the real gate (got accepted)
new-kernel: the generated kernel passed its check
```

The scaffolder writes the kernel's files and then runs the real gate over them; it holds no rules of its own. Without `--clean` the files stay, ready for claims.

**A config the gate refuses.** The same command on a config whose only source has a class outside the shared menu (`"source_class": "hearsay"`):

```
$ node scaffolder/new-kernel.mjs scaffolder/examples/broken-source-class.json --clean
[2] the source table and kind table build, and the gate accepts the empty store
 FAIL  the kernel fails to build: source src:x: bad source_class hearsay
check-demo-badclass: 1 FAILURE(S)
new-kernel: the generated kernel FAILED its check (see the named cause above)
```

The failure names the source and the value at fault, and the command exits nonzero, so a kernel with an unknown source class never starts.

## What is here

| Path | What it is |
|---|---|
| `kernel/` | the gate, schema, grounding, store, composition and analysis |
| `api/` | the typed API: open reads and the gated write, with a local provider that runs the real gate in-process |
| `scaffolder/new-kernel.mjs` | config in, working empty kernel out, checked by the real gate |
| `scaffolder/pin/` | the three files a kernel copies into its own `build/`: `vendor-substrate.mjs` pins, `check-substrate.mjs` holds the pin, `extract.mjs` turns source bytes into receipt text |
| `corpora/_shared/common-types.js` | the shared kinds a kernel adopts by hash |
| `build/emit-snapshot.mjs` | writes a kernel as `<id>.snapshot.json`: its state, sources and kinds, a `snapshot_hash` over them, and a `gate` record naming the `kernel/` that produced it |
| `docs/protocol-spec.md`, `docs/api.md` | the protocol and the API contract |
| `DERIVATION.json` | every file above, with the EpiStack commit it came from and its sha256 |

## Checking it

```
node build/check-core.mjs
```

That holds every copied file to `DERIVATION.json`, scaffolds the example config, refuses the two broken ones, and emits and loads a snapshot through the API. With `--anchor` and an EpiStack clone it also compares every file with the one at the recorded commit, which is the check that counts.

This repository is derived, never edited by hand: `node build/rederive.mjs --from EPISTACK_CLONE` recopies the listed paths and rewrites the record.

## License

`kernel/`, `api/`, `build/` and `scaffolder/` are Apache-2.0 (`LICENSE`). `corpora/_shared/common-types.js` is CC-BY-4.0 (`corpora/LICENSE`). The two specifications in `docs/` are CC0-1.0. This follows EpiStack's per-layer licensing.
