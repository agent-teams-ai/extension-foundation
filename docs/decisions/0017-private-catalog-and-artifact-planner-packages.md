---
id: ADR-0017
type: adr
status: accepted
owner: architecture
summary: Admits the three owner-selected private catalog and WASM planner packages with strict verification and installed archive qualification.
approved_by: product-owner
accepted_at: 2026-12-11
related:
  - ADR-0003
  - ADR-0004
  - ADR-0005
  - ADR-0011
  - ADR-0016
  - OD-002
  - OD-003
package_ownership:
  - package_id: extension.catalog
    package_name: "@extension-foundation/catalog"
    package_path: packages/catalog
    semantic_classification: ordinary-library
    features: [catalog-resolution]
  - package_id: extension.node-catalog
    package_name: "@extension-foundation/node-catalog"
    package_path: packages/node-catalog
    semantic_classification: ordinary-library
    features: [verified-catalog]
  - package_id: extension.artifact-planner
    package_name: "@extension-foundation/artifact-planner"
    package_path: packages/artifact-planner
    semantic_classification: ordinary-library
    features: [artifact-planning]
---

# ADR-0017: Private catalog and artifact planner packages

## Context

On 2026-12-11 the owner selected catalog option A from the PR #87 plan: two
additional private `0.0.0` packages, with TUF verification and strict expiry in
both connected and offline operation. The owner delegated the supported WASM
planner packaging route to the implementing agent and required completion of
plugin foundation E2E. Real product integration, a catalog service and the other
agent's module work remain outside this assignment.

The exact alternatives, source evidence and incremental estimates are retained
in OD-002, OD-003 and the plugin delivery plan. The catalog candidate and the
existing installed Node/Chromium resolver experiment supply reusable mechanism
code. They do not supply package admission for a different identity.

This decision extends only ADR-0016's exact package set and preparation scope.
ADR-0016 remains the effective owner of `extension.core` and
`extension.node-artifact`; its accepted bytes and digest remain unchanged. The
same independent installed-consumer and authenticated source-bound evidence
requirements apply separately to each additional package.

## Decision

### Exact ordinary libraries

The three ownership entries above may materialize as substantive private
`0.0.0` ordinary libraries on the
`independent-replacement-or-release-lifecycle` basis. The portable catalog owns
authority routing, closed snapshot admission and release selection. Its Node
adapter owns established TUF transport/cache integration. The planner owns the
existing bounded artifact dependency calculation and its WASM implementation.
These are cohesive ordinary-library boundaries with separate dependency and
replacement needs, not new module composition or plugin lifecycle contracts.

Official Foundation preparation may precede each additional package's first
admission record while retaining and validating the existing pair's records.
Only a physically absent record for one of these exact accepted identities
permits preparation. An invalid present record, altered ownership, orphan
record, unsupported boundary or missing existing record still refuses. The
complete topology and publication gates continue to require genuine evidence
for every materialized package. Preparation is never an admission receipt.

### Portable catalog and strict Node verification

`@extension-foundation/catalog` has inert curated root exports and no Node,
TUF, artifact-loader, GM, LMU or product dependency. It chooses one authority by
exact name, longest matching namespace and explicit default, and fails closed
without trying another authority after failure. Closed schema 1 binds logical
authority, version, validity and the release payload. An accepted checkpoint
detects rollback and same-version equivocation. Catalog facts and moderation
outcomes do not grant permission to load or execute an artifact.

`@extension-foundation/node-catalog` depends on the portable package and the
exact locked official `tuf-js` implementation. Its public API accepts explicit
bootstrap/cache/source inputs without exposing TUF implementation types.
Connected reads and signed-directory imports use the same standard verifier,
including root thresholds, sequential rotation, length/hash verification,
retained versions and metadata expiry. Offline operation never bypasses expiry,
silently resets failed state or treats an unverified cached payload as success.

The consuming Host owns the approved bootstrap root, protected serialized
metadata directory, retained checkpoint, trustworthy clock and recovery policy.
TUF uses its normal host clock; a payload clock input does not control the
upstream verifier. Orderly restart evidence does not establish crash-atomic
storage or concurrent writer safety. This scope selects no global TTL, clock
skew allowance, grace period, production key quorum, KMS/HSM, RPO or RTO.
Catalog signing, moderation and the PostgreSQL-backed catalog service remain
with the catalog owner under ADR-0003. Operational deployment choices in
OD-002 remain open where this bounded library does not decide them.

### Explicit WASM asset profile

Choose the exact package-local route from option A. Generate the ordinary
TypeScript library scaffold with the installed Foundation recipe and retain
its original plan as provenance. Apply and verify only the following
package-specific delta for `@extension-foundation/artifact-planner`:

- Keep the ordinary compiled root JavaScript/declaration exports and
  `files: [dist]`; add only `./solver.wasm` pointing to `./dist/solver.wasm`.
- Compile TypeScript through the ordinary compiler, then run the reviewed
  TypeScript build entry to build the locked Rust source, bundle the existing
  exact SemVer dependency and copy the WASM, notices and required source/license
  material into `dist`. No install-time build, downloader or network fallback
  enters the installed package.
- Add the exact `ES2024` plus `DOM` compiler libraries needed for portable
  WebAssembly types, retaining `types: []` and strict checking. Node build
  tooling and consumers receive their own effective strict compiler coverage.
- Retain explicit Rust/toolchain/Cargo-lock/build/license inputs under this
  package. Bind them, the JavaScript dependency lock, official scaffold plan,
  all consumers and qualification workflows to the authenticated source proof.
  Output and dependency caches remain outside the input subject.

The root provides an inert factory accepting caller-owned WASM bytes and a
bounded planning operation, the selected policy identity, release-manifest
decoding and their data types. Creating a planner explicitly instantiates its
WASM; importing the package does not load a file, access the network or allocate
a runtime instance. Unknown policy identities refuse. Resource limits and
failure outcomes retain the existing qualified semantics. This is a Host-side
artifact planner, not an artifact loader, grant store, catalog resolver service,
execution sandbox or replacement for Get Modular's composition graph.

The exact local profile is verified by existing package topology and installed
artifact checks. It is not a new generic scaffolder or an extension to
Foundation's ordinary recipe. A future general asset recipe belongs upstream
when another supported boundary demonstrates that reusable need.

### Ownership and qualification

An outer disposable consumer joins catalog facts, the exact planner result and
verified artifact installation through their public contracts. The Host retains
current authority at acquisition/effect boundaries. GM owns composition and LMU
owns the complete update operation; neither implementation is changed here.
The new libraries have no global registry or hidden update coordinator.
Consumers own instance replacement and outstanding work; these packages alone
make no production hot-update, migration or hostile-code containment claim.

Qualification must install actual retained archives into cold disposable
consumers outside workspace aliases. Node 24 and 26 exercise connected and
offline trust, rejection and restart; the planner runs its actual archive and
WASM in Node and Chromium, preserving independent semantic and resource
oracles. Portable-only consumers do not install Node/TUF/tooling dependencies.
Private import, inert import, declarations, package closure and exact asset
identity checks remain mandatory. Provider evidence binds a successful named
step to each actual package, conformance source, archive and closed input set.
Existing package receipts cannot substitute for any new package's proof.

## Consequences

- Five explicit private packages are admitted through the existing protected
  development and qualification route. Public npm publication and stable SPI
  adoption retain their separate gates.
- Catalog users can select the portable boundary without the Node adapter; the
  strict adapter intentionally rejects expired offline repositories.
- Planner consumers receive one explicit asset and no installer. The repository
  accepts responsibility for its narrow Rust/WASM build and license closure.
- Real products and catalog operations remain separate work. Passing package
  tests does not certify their authority, durability or deployment profiles.

## Rejected alternatives

- Merge portable routing and Node/TUF into one package: forces platform and
  verifier dependencies on consumers that need only the neutral facts.
- Keep all three mechanisms as TEST candidates: leaves the owner's requested
  ordinary supported package delivery incomplete.
- Extend Foundation's generic recipe before this delivery: adds a separate
  shared release/adoption dependency for one already qualified asset profile.
  An exact local delta preserves ordinary scaffold provenance and a smaller
  maintenance obligation for this scope.
- Let a custom generic scaffolder or permissive exports replace verification:
  weakens the existing owner, source and package constraints unnecessarily.
- Permit stale offline metadata or infer production custody from fixture keys:
  contradicts the selected strict expiry profile and confuses test evidence
  with operational trust.
