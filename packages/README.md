# Packages

## Implemented provisional libraries

| Public package root | Owned feature | Guide |
| --- | --- | --- |
| `@extension-foundation/core` | `contributions` | [Contract authoring and installed examples](core/README.md) |
| `@extension-foundation/node-artifact` | `verified-artifact` | [Supported native profile and typed Host binding](node-artifact/README.md) |
| `@extension-foundation/catalog` | `catalog-resolution` | [Portable routing, snapshot facts and release selection](catalog/README.md) |
| `@extension-foundation/node-catalog` | `verified-catalog` | [Strict connected and offline TUF verification](node-catalog/README.md) |
| `@extension-foundation/artifact-planner` | `artifact-planning` | [Explicit WASM asset and bounded artifact planning](artifact-planner/README.md) |

[ADR-0016](../docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
owns the original core and node-artifact pair.
[ADR-0017](../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md)
adds only the two catalog packages and artifact planner. All five are private
`0.0.0` ordinary libraries with reviewed official Foundation scaffold plans.
The planner retains its ordinary plan plus the exact accepted build and WASM
asset delta; it does not introduce a new generic scaffold recipe.

The core, catalog and planner select no Node ambient types. The two Node adapters
use the explicitly selected Node compiler base. Each package exposes its curated
JavaScript root; only the planner additionally exports `./solver.wasm`. Its
`tooling/build.ts` is a governed development entrypoint. Locked Rust sources,
toolchain, notices and license inputs remain owned by that package and bound to
its source proof.

The resolver harness in `fixtures/pubgrub-wasm-spike` is an explicit TEST
workspace installed by the root frozen pnpm lock. It is outside this production
package catalog and does not add another admitted library.

Read the [current work and evidence](../docs/architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
before treating a package as admitted. The
[original pair's qualification report](../docs/research/packaged-foundation-qualification-2026-11-26.md)
retains its historical evidence. Each package requires its own current
authenticated admission evidence. The workflow retains the actual tested
archives and exercises their public contracts in disposable consumers; no npm
publication, real product integration or catalog service rollout is implied.

## Authoring and qualification route

Start from the [repository development prerequisites](../README.md#development).
Use one of the existing disposable consumers below for the guarantee being
changed. A contributor does not need to create a product, obtain production
credentials or implement another plugin manager to exercise these libraries.

| Developer task | Maintained example | What it proves |
| --- | --- | --- |
| Define a typed contribution and exact operation binding | [Core guide](core/README.md), [independent installed consumers](../tests/packaged-core.test.ts) | Useful owner-defined behavior, complete preflight, required rejection and explicit optional omission |
| Route and read signed catalog facts | [Catalog guide](catalog/README.md), [Node catalog guide](node-catalog/README.md), [cold catalog campaign](../tests/qualification/catalog/packed.qualification.ts) | Explicit authority, strict online/offline TUF and checkpoint behavior from installed packages |
| Select exact artifact dependencies | [Planner guide](artifact-planner/README.md), [installed Node/Chromium harness](../fixtures/pubgrub-wasm-spike/README.md) | One archive and WASM asset, explicit finite inputs, independent semantic outcomes and Worker closure |
| Author, sign, install and invoke a useful test plugin | [Independent author journey](../tests/qualification/artifact/author-host.ts), [public artifact guide](node-artifact/README.md) | Separate author/contract/admission archives, actual signature/digest verification, useful review/quota effects and receiver refusals |
| Join catalog, planning and verified execution | [Joined installed consumer](../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts), [artifact campaign](../tests/qualification/artifact/packed.qualification.ts) | Public package boundaries join through a disposable Host; catalog facts do not grant an effect |

The author journey removes its producer directories before the consumer runs.
Copy a small contract/example as the starting point for an experiment; do not
import qualification helpers into a production package. Product semantics,
grants, canonical state and complete update operations keep their actual owners.

### Install private archives in a disposable consumer

These private `0.0.0` packages are not published npm installation coordinates.
Pack the built packages from this repository into an existing absolute directory:

```sh
mkdir -p /absolute/ef-archives
pnpm --dir packages/core pack --pack-destination /absolute/ef-archives
pnpm --dir packages/catalog pack --pack-destination /absolute/ef-archives
pnpm --dir packages/node-catalog pack --pack-destination /absolute/ef-archives
```

In a separate empty directory, create an ESM `package.json` with `private: true`.
For the catalog pair, use the exact archives both as direct dependencies and as
the Node adapter's private catalog dependency:

```json
{
  "name": "ef-disposable-consumer",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "@extension-foundation/catalog": "file:/absolute/ef-archives/extension-foundation-catalog-0.0.0.tgz",
    "@extension-foundation/node-catalog": "file:/absolute/ef-archives/extension-foundation-node-catalog-0.0.0.tgz"
  }
}
```

For this pnpm consumer, add the explicit override in `pnpm-workspace.yaml`:

```yaml
packages:
  - .
overrides:
  "@extension-foundation/catalog": "file:/absolute/ef-archives/extension-foundation-catalog-0.0.0.tgz"
```

Run `pnpm install` once to create that disposable consumer's lock, then
`pnpm install --frozen-lockfile` for repeat installation. The published TUF
dependencies still require ordinary registry access on a cold cache. The
override prevents looking up the private catalog version in a registry; it
does not bypass package integrity. Use only the public roots and the planner's
documented asset export, never `packages/*/src` or a private `dist` import.
The repository's automated installer additionally checks the complete locked
dependency graph and archive integrity before execution.

### Focused checks and actual mechanisms

After the repository build, these focused commands require no product keys or
GitHub admission credential:

```sh
pnpm qualification:typecheck
pnpm qualification:check
pnpm qualification:core-packed:check
pnpm qualification:catalog-packed:check
pnpm docs:changed
```

The catalog campaign starts its own signed loopback repository and cleans its
owned directories. The core/catalog pack commands may rebuild their TypeScript
output through the normal `prepack` lifecycle. Keep concurrent writers away
from the same package output directory.

For actual planner/browser execution, use the
[exact harness instructions](../fixtures/pubgrub-wasm-spike/README.md#exact-inputs-and-reproduction).
They name the pinned Rust build, Chromium installation, retained archive and
explicit Node-only route. A missing browser or a Node-only pass is not browser
evidence. Check the solver's exact finite-budget regression with:

```sh
cargo +1.92.0 test --locked --lib --manifest-path packages/artifact-planner/solver/Cargo.toml
```

For the signed artifact journey, use Linux x64 and the
[native tool setup](node-artifact/README.md#run-the-actual-qualification): the existing installer
verifies exact ORAS, Cosign and Distribution releases. Set `EF_ARTIFACT_TOOLS_DIR`
to an owned absolute directory, run
`node tests/qualification/artifact/install-native-tools.ts`, then
`pnpm qualification:artifact-packed:check`. The campaign owns a disposable
registry, signing keys and temporary consumer directories. GHCR, Harbor,
Electron and native Extism each retain the additional prerequisites and actual
checks in the existing plugin qualification workflow; a local loopback pass
does not substitute for them.

### Delivery and failure diagnosis

Use `pnpm check:changed` while editing, then the repository's required
`pnpm check:fast` and `pnpm check` gates. Full topology/admission requires an
authorized GitHub evidence reader through `GITHUB_TOKEN`; the owning workflows
provide it. A missing credential is an unavailable admission check, not a failed
library implementation and not permission to disable or fake the gate. Continue
the independent focused commands, then use the ordinary authenticated CI route.

Changed implementation, tests, build/toolchain inputs or packaged README bytes
invalidate the old source-bound qualification. The push producer first emits
genuine records; update admission coordinates from the completed collector and
verify the unchanged source closure on the reviewed head. Keep failed, skipped,
unselected, running and successful checks distinct. The
[current plan](../docs/architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
owns completion and later work; this guide is the developer entry route, not
another backlog.

## Admission and new packages

Every additional package requires an accepted package-specific ADR and a real
feature-owned implementation slice admitted through
`architecture/package-catalog.json`. Admission also requires a versioned
`architecture/package-admissions/<encoded-package-id>.json` record proving one
of the package bases preserved by ADR-0013: an independent deployment or isolation
boundary, an independent replacement or release lifecycle, a public SPI with
two implementations, or two independent consumers. Evidence uses exact source
commits, passed conformance, canonical locations, and distinct digests. URL
aliases or mirrors of the same bytes do not count twice. Publication additionally
resolves stable provider repository IDs and verifies the referenced evidence
bytes; a repository slug alone cannot prove consumer independence. Package
admission does not transfer module semantic ownership to Foundation; that
separate extraction requires two independently authored consumers,
cross-consumer conformance, and an accepted extraction decision.

Do not add placeholder packages or empty DDD layers. Use the deterministic
scaffolding plan, review, apply, and recovery workflow documented in the
architecture overview.
