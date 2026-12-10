# Private PubGrub-WASM feasibility experiment

This is TEST-only evidence for C3 of the EF plugin delivery plan. It is a
Host planner implementation experiment, not a plugin artifact, public SPI,
installer, runtime authority or accepted production solver. It adds no new
resolution algorithm: the Rust wrapper invokes upstream `pubgrub::resolve`.

## Exact inputs

- PubGrub 0.4.0 at `65355b4a1192c5a0fadb81f301e6dea713ae78d8`.
- Rust/Cargo 1.92.0; `wasm32-unknown-unknown`; `Cargo.lock` fixes the closure.
- npm semver 7.8.5 interprets npm ranges before snapshot-local integer ranks.
- TypeScript 7.0.2 strict; Node 24.22.3 for the recorded local execution.
- esbuild 0.28.2 bundles ordinary JavaScript from the maintained TypeScript.
- Playwright 1.65.1 selects Chromium 159.0.8154.6 / revision 1255.
- node-or-bun 0.3.0 owns finite command execution in the build/pack harness.

See `NOTICE`, `LICENSE.pubgrub`, `LICENSE.semver` and the Cargo/npm locks.
The MPL wrapper source is retained; the unchanged engine source is available
at the immutable upstream revision. No vendored engine or generated binary is
needed in Git. Distribution admission remains with the owning consumer.

## Reproduction

Install the pinned minimal Rust toolchain plus its WASM target using rustup.
Keep build/cache directories outside the repository where space is limited.

```sh
rustup toolchain install 1.92.0 --profile minimal --target wasm32-unknown-unknown
npm ci --ignore-scripts --no-audit --no-fund
CARGO_BUILD_JOBS=1 cargo build --release --locked --target wasm32-unknown-unknown
node ts/build.ts
node node_modules/typescript/bin/tsc --project tsconfig.json
node node_modules/playwright/cli.js install chromium --only-shell
node ts/qualify.ts
```

`CARGO_TARGET_DIR` selects an ordinary build location. `C6A_CHROMIUM` may name
an exact, recorded executable for the bounded experiment; otherwise use the
Playwright-owned install. It is not an automatic browser fallback or a change
to the owning LMU qualification profile.

`node ts/qualify.ts --node-only` is the explicit partial local route. The full
command requires actual Chromium, records a failed browser prerequisite, and
exits nonzero when it is unavailable. It never converts that failure to a skip
or browser PASS. `results/packed.json` first preserves completed Node evidence
so a later browser failure cannot erase what was actually measured.

## Narrow integration surface

The packed Host dependency exports `createEngine(wasmBytes)`,
`plan(input, engine)`, `readReleaseManifest(encoded, digest)` and
`releaseManifest(release)`, plus private input/result types. The
`./solver.wasm` asset is read by the Host; Node plugin loader policy remains
unchanged. Planning receives a finite admitted metadata snapshot and returns
an immutable exact selection or typed refusal, with zero registry calls,
evaluation, permission mutation or installation.

`PlannerInput.manifests` contains already captured inert manifest bytes from
the separate verifier/catalog owner. This experiment checks exact canonical
release-fact equality. Its synthetic corpus is not evidence of cryptographic
artifact verification; the installed signed-asset join must supply those real
facts. The owner parser accepts closed, bounded JSON data, freezes decoded
facts, and receives the artifact digest separately: a manifest cannot provide
its own digest. Unknown keys, malformed fields and over-budget input refuse.
Insignificant JSON whitespace is permitted. No grants are inferred from
compatibility or dependency edges.

The first profile has one version per plugin identity/target/scope. Fixed Host
compatibility prunes before choice; explicit variable peer providers constrain
the same solve. Every desired installed root is supplied, including any pinned
existing peer provider. A prior transitive entry alone cannot establish peer
presence. The prior lock preserves exact artifacts outside allowed changes;
provider rebinding has a separate explicit `changes.rebind` authorization.
Omitted `prior.peerBindings` means the private prior had no such bindings.
Optional absence creates no edge or installation. Selected cycles, including
required peer-provider edges, refuse as `unsupported-selected-cycle`, without
claiming global unsatisfiability or searching alternatives in a second solver.

The corpus covers handwritten expected selections/refusals and reversal of
input ordering. It includes greedy-failure and unsatisfiable diamonds, npm
prereleases/build metadata, fixed Host pruning, explicit peers, optional
absence/denial/incompatibility, bundles, extension points, cycles, exact prior
pins, allowed add/remove/replace/rebind deltas, declared finite windows, missing
metadata, malformed manifests, captured-fact tampering and resource budgets.

The harness packs the generated dependency, installs that archive into an
independent consumer with zero runtime dependencies, checks its declarations
without Node ambient types, and invokes its actual exported JavaScript/WASM.
The browser harness bundles JavaScript from that same installed archive and
serves its same WASM bytes over a loopback, cross-origin-isolated test origin.
It has no alias to implementation source. Package-private path access is
separately refused by Node's exports mechanism.

The Worker stop probes run real conflict-heavy PubGrub work. Shared memory
records entry to the engine and whether it returned. Node awaits native Worker
termination; Chromium additionally requires Playwright to observe both native
Worker execution-context close events. These native Worker boundaries are
specialized probes, not replacements for the reusable command runner. A
positive control processes an actual completed reply, then proves that the
same captured reply is discarded after the receiving owner closes. The
requested 1 ms deadline is a test input; observed termination time is measured
separately and is not asserted to be 1 ms.

The qualified producer checkpoint `c7add1a6` passed
**61 handwritten scenarios and 104 actual engine calls in each of Node and
Chromium**, using the same installed archive, in completed
[hosted run 48425837433](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48425837433).
The [delivery checkpoint](../../docs/architecture/plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09)
records its exact retained archive, source identities and Worker observations.
This evidence belongs to that producer/archive; later package or documentation
changes do not rewrite its receipts or imply identical archive bytes.

## Historical local checkpoint

The following retained local JSON results predate that hosted qualification.

The pinned WASM release build passed. Its binary is 247,079 bytes with zero
WASM imports. The recorded Node checkpoint passes 58 handwritten scenarios
through 98 actual engine calls, including opaque object-key identities and
refusal of budgets that cannot be represented by the WASM ABI. It includes
10/100/1000-candidate timing samples, a completed conflict-heavy solve,
independent installed declarations and actual Worker stop/late-result controls.
Exact case counts, actual engine-call counts, timings, memory, artifact hashes
and observed environment are in `results/packed.json` and `results/build.json`.
`results/cargo-inputs.json` records exact crate versions, source pins and their
declared license metadata; it is not a legal admission decision.

The local ordinary Chromium download returned HTTP 403 from the Playwright CDN;
that is an unavailable prerequisite, not a browser PASS or solver incompatibility.
No actual product Host startup, memory or deadline budget has been supplied.
The recorded timings are measurements, not a production performance-fit claim.

`results/*.json` retains measured outcomes. Frozen corpus expectations are
handwritten and never derived from the solver's selected output. Planning
correctness, package portability, bounded Worker termination, signed metadata
custody and production admission are distinct evidence boundaries.
