# Installed artifact planner qualification

This directory is the TEST harness for the private
[`@extension-foundation/artifact-planner`](../../packages/artifact-planner/README.md)
package under [ADR-0017](../../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md).
The maintained implementation, Rust/toolchain/lock inputs and licenses now live
in that package. This directory no longer exports or packs a second resolver.
Its earlier name and retained JSON identify the historical feasibility evidence.
No real product Host or catalog service is integrated here.

The full browser route also qualifies portable contribution and catalog
behavior in a separate cold consumer of the actual core/catalog archives.
It reuses this harness's Chromium lifecycle while retaining the planner-only
consumer's independent dependency closure. Its visible useful result,
required/optional refusals, strict catalog expiry, selected-authority failure,
receiver revocation and actual listener removal are independently asserted.
This is browser-portable library evidence, not a browser TUF adapter, OCI
installer, production Host or sandbox.

## Exact inputs and reproduction

The package owns PubGrub revision
`65355b4a1192c5a0fadb81f301e6dea713ae78d8`, Rust/Cargo 1.92.0, the locked WASM
target and SemVer 7.8.5. Its ordinary strict compiler and package build are
selected by the shared workspace lock. This existing TEST fixture is an explicit
pnpm workspace member with development dependencies on the planner, core and catalog public roots;
it is not another admitted production package. The fixture retains TypeScript
7.0.2, esbuild 0.28.2, Playwright 1.65.1 and node-or-bun 0.3.0.

First install the repository's exact workspace dependencies and the pinned
Rust toolchain. Then run from the repository root:

```sh
rustup toolchain install 1.92.0 --profile minimal --target wasm32-unknown-unknown
pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile
pnpm --recursive --filter "./packages/**" build
pnpm --dir fixtures/pubgrub-wasm-spike exec tsc --project tsconfig.json
pnpm --dir fixtures/pubgrub-wasm-spike exec playwright install chromium --only-shell
node fixtures/pubgrub-wasm-spike/ts/qualify.ts
```

Build all supported packages before checking the fixture's strict consumer types;
the portable browser entry consumes the installed core/catalog declarations too.
`ts/build.ts` remains the planner-only delegate to that package's ordinary build. `pnpm pack`
executes its normal prepack lifecycle and converts the workspace catalog
reference into the exact installed SemVer dependency. `CARGO_TARGET_DIR` may
select an owned external cache; package clean otherwise removes its local
`.cache` output. There is no separate fixture Rust build or hidden solver copy.

`EF_QUALIFICATION_ARTIFACT_DIR` selects the retained archive/report directory.
`EF_PLANNER_INPUT_ARCHIVE` selects an existing absolute
`extension-foundation-artifact-planner-<version>.tgz`, named by the planner's
package version, for the second Node runtime;
that route copies and checks the same archive instead of rebuilding it.
`EF_QUALIFICATION_BROWSER`, or the existing explicit `C6A_CHROMIUM` input,
selects the recorded Chromium executable. Without either setting the fixture
uses the exact Playwright-owned browser installation, not an automatic fallback.

`node fixtures/pubgrub-wasm-spike/ts/qualify.ts --node-only` is an explicitly partial route. The full command
requires actual Chromium and exits nonzero if browser execution fails. The
report first preserves completed Node evidence, then records the actual browser
outcome. Missing browser execution is never reported as browser PASS. Node 24
can use the partial route after the same archive already passed Chromium with
Node 26; each report keeps that distinction.

## Installed contract and independent outcomes

A cold consumer installs only the actual maintained package archive and its
exact `semver@7.8.5` runtime dependency and the matching packed Core operation guard. A fresh npm metadata cache produces the
consumer lock; archive integrity, the complete package graph and SemVer integrity
and dependency edges must match the reviewed root `pnpm-lock.yaml` before
ordinary `npm ci`. A second fixture dependency lock is not maintained.
It checks installed declarations with
strict TypeScript and no Node ambient types. Runtime imports use the public
root; private path access must refuse. The root exposes `createArtifactPlanner`,
`artifactPlannerPolicy` and `readReleaseManifest`, not raw solver ranks or an
engine constructor. Root import is tested while WASM compilation and network
access refuse, and explicit malformed WASM construction must reject.

The Host supplies unchanged `./solver.wasm` bytes from this same admitted
package/version. Arbitrary caller WASM has no claimed compile/start/call bounds.
The browser bundles through the installed package's public export from the
cold consumer directory and serves that same archive's WASM over a loopback
cross-origin-isolated origin. It has no implementation-source alias.

The generated Node/browser/Worker JavaScript bootstrap files deliberately
exercise installed JavaScript and module/export behavior without TypeScript
source execution. Their owning infrastructure is maintained in strictly checked
TypeScript. The separate installed declaration consumer covers the public types. The
producer harness declares an ordinary workspace development dependency through
the maintained package's public root for its own typecheck; cold runtime consumers still install
only the retained archive and reviewed dependency bytes.

The 63 named corpus cases preserve the previous 61 semantic and immutable-lock
oracles and add unknown input/prior policy refusals before any actual WASM call.
They cover exact/transitive selection, greedy-failure and unsatisfiable diamonds,
SemVer prereleases/build metadata, explicit peers, optional outcomes, bundles,
points, selected cycles, exact prior pins and permitted deltas, finite windows,
missing or changed captured metadata, bounded JSON and resource budgets. Expected
selections/refusals and manifest specimens are independently handwritten;
reversing input order must preserve the canonical lock or refusal. No expected
answer is generated from the solver's chosen output.

A test-only observer wraps actual `WebAssembly.instantiate` exports and forwards
unchanged calls/results to the real instance. It records actual `solve_json`
entry, return, call count and memory without exposing an engine API from the
package. Each isolated realm restores its native instantiator after construction.
This observer is not an alternate solver or a production extension point.

Both Worker probes execute real conflict-heavy work. Shared memory records
engine entry and return. Node awaits native termination; Chromium requires
Playwright to observe both Worker execution-context close events. A positive
control processes a real completed reply and then discards that same reply after
the receiving owner closes. The requested 1 ms stop delay is a test input, not
a production stop-latency guarantee. The planner itself owns no pool or scheduler.

The outer installed-package journey separately joins authenticated catalog
facts, captured artifact release metadata, exact planning and current-authority
artifact use. The synthetic corpus does not stand in for signatures, TUF trust
or actual product authority. New package evidence must bind its own source and
archive; the retained checkpoints below are historical.

## Historical hosted spike checkpoint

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

A supplied `EF_PLANNER_INPUT_ARCHIVE` requires the corresponding versioned Core
archive in the same directory. Both exact archives enter the cold npm lock;
the receipt records both hashes. A normal producer packs Core alongside the
planner. Missing matching Core bytes refuse instead of fetching an older npm
Core release.
