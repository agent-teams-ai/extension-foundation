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

Read the [current qualification report](../docs/research/packaged-foundation-qualification-2026-11-26.md)
before treating a package as admitted. Each package requires its own current
authenticated admission evidence. The workflow retains the actual tested
archives and exercises their public contracts in disposable consumers; no npm
publication, real product integration or catalog service rollout is implied.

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
