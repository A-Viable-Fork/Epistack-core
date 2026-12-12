# Pin to build a kernel, fork to change EpiStack

## Pinning: building your own kernel

Your kernel lives in its own repository. It holds what is yours (a config, a corpus, a builder) and a pinned copy of this core's gate.

1. Copy `scaffolder/pin/vendor-substrate.mjs`, `check-substrate.mjs` and `extract.mjs` into your repository's `build/`.
2. Clone this core (or EpiStack itself) at the commit you want, then pin it:

   ```
   node build/vendor-substrate.mjs --from PATH_TO_CLONE --with-emit
   ```

   That copies `kernel/`, the license and the snapshot emitter into `vendor/epistack/` and writes `substrate.lock.json`: the upstream, the commit, and a sha256 for every file. It refuses a clone with uncommitted changes, so the lock always names a commit that holds exactly those bytes.
3. Write your builder as `build/<id>-build.mjs`, importing the gate from `../vendor/epistack/kernel/`. It exports `buildKernel()`, which returns `{ state, tables }`. The scaffolder writes a builder from a config, but only inside a tree laid out like this one; writing straight into a pinned repository is not built yet, so for now scaffold in a copy of this core and move the builder and corpus across, pointing the builder's imports at `../vendor/epistack/kernel/`.
4. Emit your kernel as a snapshot:

   ```
   node vendor/epistack/build/emit-snapshot.mjs <id> <id>.snapshot.json --root .
   ```

5. Run `node build/check-substrate.mjs` in your gate. It fails if anything under `vendor/epistack/` differs from the lock. Run it with `--anchor PATH_TO_CLONE` to check the lock against the commit itself.

Never edit `vendor/epistack/`. If the gate needs to change, the change goes upstream, and you re-pin in a commit of your own.

### What the pin buys you

Every snapshot carries a `gate` record. Its `kernel_hash` is a sha256 over every `kernel/` file's path and content, so it is the same in EpiStack, in this core, and in your pinned copy, whatever the commits. A reader recomputes it over the gate they run and knows whether your snapshot came from the same gate. The `snapshot_hash` covers your claims, sources and kinds; the gate record sits beside it, so pinning a newer gate never changes what your claims hash to.

## Forking: changing EpiStack itself

Fork when you want a different gate: a new grading rule, a new record type, a change to how crossing works. Make the change in the fork, with its checks, and propose it upstream. Until it lands, any kernel that pins your fork writes a different `kernel_hash`, which is the honest signal that it runs a different gate.

A kind, a ceiling, a source class or a free parameter of your own community is not a reason to fork. Those are your kernel's config, and the scaffolder and the gate already take them.
