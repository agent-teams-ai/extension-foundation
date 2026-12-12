# Packages

<!-- cspell:words pubgrub pnpmfile rustup rustc nocapture -->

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
| Update an installed plugin through GM, Effect and LMU | [Composed installed Host](../tests/qualification/artifact/composed-host.ts), [review journey](../fixtures/composed-review-consumer/journey.ts) | Actual A-to-B operation, held A work, incompatible B refusal, sibling preservation, disable/remove and orderly reconstruction in a fresh process |
| Join catalog, planning and verified execution | [Joined installed consumer](../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts), [artifact campaign](../tests/qualification/artifact/packed.qualification.ts) | Public package boundaries join through a disposable Host; catalog facts do not grant an effect |
| Capture a signed Wasm module and execute one bounded operation | [Wasm capture guide](node-artifact/README.md#verified-wasm-capture-and-native-consumer), [installed native campaign](../tests/qualification/artifact/wasm.qualification.ts) | Exact captured bytes reach the selected native ABI; useful output, current receiver authority and actual process exit are checked separately |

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

### Private versions and supported formats

All five packages remain private `0.0.0` archives. Use the exact archive digest
and its current source-bound evidence to identify a qualified candidate. The
following version fields describe different boundaries:

| Boundary | Current format and limit | Compatibility action |
| --- | --- | --- |
| TEST contribution carrier | `schemaVersion: 2`; exact owner-defined point and payload revisions | Follow the [explicit revision transition](core/README.md#adding-an-explicitly-supported-revision); a package version does not convert a payload |
| Signed catalog | Schema 2; at most 65,536 bytes, 128 release rows and 128 covered identities; candidate resolution requires a complete signed window | Follow the [private schema migration](catalog/README.md#private-schema-migration); preserve bootstrap, cache and checkpoint when replacing the writer/reader cohort |
| Captured JavaScript | `self-contained-esm-v1`, Linux x64 adapter with target `node/linux/x64` and an exact Host binding | Use the existing [ESM artifact limits](node-artifact/README.md#artifact-format); current authority remains a separate decision |
| Captured Wasm | `wasm-module-v1`, signed target `wasm32/extism-v1`; one `application/wasm` module of at most 65,536 bytes | Use the separate capture factory and an explicitly selected executor; capture does not grant native execution |

The current catalog reader rejects schema 1, and the retained former reader
rejects schema 2. Same-version catalog content changes still refuse as
equivocation. Installation identity, OCI digest, module digest and runtime
generation also remain distinct. These private profiles provide no public
support or deprecation window; the current delivery record names the completed
platform and toolchain evidence.

### Reproduce the signed author and update journey

Use the repository's pinned development toolchain on Linux x64, after its
dependency installation and package build. The existing campaign creates its
own loopback OCI registry and disposable signing keys. Choose an owned native
tools directory and a new empty absolute output directory for each run:

```sh
export EF_ARTIFACT_TOOLS_DIR=/absolute/native-tools
export EF_QUALIFICATION_ARTIFACT_DIR=/absolute/ef-qualified
mkdir -p "$EF_QUALIFICATION_ARTIFACT_DIR"
pnpm exec node tests/qualification/artifact/install-native-tools.ts "$EF_ARTIFACT_TOOLS_DIR"
pnpm qualification:catalog-packed:check
pnpm exec node fixtures/pubgrub-wasm-spike/ts/qualify.ts --node-only
pnpm qualification:artifact-packed:check
```

The catalog and Node-only planner producers populate the exact archives consumed
by the joined artifact campaign. The output directory must initially be empty;
it is intentionally populated before the artifact command. Leave
`EF_CATALOG_INPUT_ARCHIVE_DIR` and `EF_PLANNER_INPUT_ARCHIVE` unset for this new
producer route. The Node-only prerequisite does not replace the workflow's
required Chromium qualification.

The [native installer](../tests/qualification/artifact/install-native-tools.ts)
verifies the pinned ORAS, Cosign and Distribution releases. The
[author harness](../tests/qualification/artifact/author-host.ts) builds the
contract, admission adapter and two author archives separately, signs their
actual executable bytes, and installs the Host from package archives. Each
author compiles against only the installed contract declarations. The final
author archive declares an exact contract peer; its executable has no runtime
contract import. The contract, author and admission-adapter producer directories
are removed before the installed Host executes.

The same run exercises the actual installed Get Modular assembly, its Effect
adapter and retained LMU archive. Fourteen shared semantic cases run against
each author. The composed journey refuses an incompatible payload revision
before evaluation, keeps admitted A work while B serves, preserves unrelated
work, disables fresh admission and drains/removes the two owned generation
files. A separate process restores the original disabled checkpoint and receipt
without preparing or evaluating a provider. This is the finite cooperative
TEST Host profile; orderly reconstruction does not establish crash recovery or
production state migration. The current plan owns the qualified profile and
remaining work.

The output directory contains the private
`ef-qualification-document-review-contract-0.0.0.tgz`, admission and author
archives, plus `candidate-author-journey.json` and
`composed-review-journey.json`. These reports bind actual archive, executable
and consumer-lock digests to the observed outcomes. The
[package workflow](../.github/workflows/package-conformance.yml) retains them
with its source-bound evidence and separately runs the Node 24 consumer over
the Node 26 producer archives. A local run supplies local observations; use
the current authenticated package records for admission. The
[LMU provenance record](../tests/fixtures/packaged-artifact/vendor/lmu-provenance.json)
identifies that exact private dependency and its support limits.

### Build a contract-only review author

Use the contract archive from the campaign above, or the matching retained
workflow artifact identified by the current delivery record. In a separate
empty directory outside this workspace, create this `package.json`, replacing
the archive path with its actual absolute location:

```json
{
  "name": "@ef-qualification/document-review-alternate-author",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "files": ["output"],
  "exports": {
    ".": {
      "types": "./output/index.d.ts",
      "import": "./output/index.js"
    }
  },
  "dependencies": {
    "@ef-qualification/document-review-contract": "file:/absolute/ef-qualified/ef-qualification-document-review-contract-0.0.0.tgz"
  }
}
```

Create `review-contract.ts` as a type-only bridge to the installed package:

```ts
export type {
  QuotaContribution, QuotaPlugin, ReviewContribution, ReviewPlugin,
} from "@ef-qualification/document-review-contract";
```

For a reproducible starting point, copy the existing independently authored
implementation and inert declaration fixture into this project:

```sh
cp /absolute/ef-checkout/tests/fixtures/packaged-artifact/review-alternate-author.ts index.ts
cp /absolute/ef-checkout/tests/fixtures/packaged-artifact/review-declarations.ts review-declarations.ts
```

A new author implements `review: ReviewPlugin["review"]`,
`publishFinding: ReviewPlugin["publishFinding"]` and
`admitQueue: QuotaPlugin["admitQueue"]` from the installed semantic contract.
It specifies UTF-16 title length, `null`, single callback invocation, unchanged
exceptions and quota behavior. The declaration fixture supplies the exact
point, operation, payload revisions and settings for this campaign. These are
two private TEST owners' contracts. Copying the example reproduces their
behavior; it does not establish a newly independent implementation.

Create `tsconfig.json` with the same strict portable compiler settings as the
[author project builder](../tests/qualification/artifact/author-project.ts):

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2024"],
    "types": [],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "skipLibCheck": false,
    "noEmitOnError": true,
    "declaration": true,
    "outDir": "output"
  },
  "files": ["index.ts", "review-contract.ts", "review-declarations.ts"]
}
```

Install the local contract archive and compile with the checkout's qualified
TypeScript 7.0.2 tool. The compiler is development tooling; provider source and
Node ambient types do not enter the author project:

```sh
pnpm install --lockfile-only --offline --ignore-scripts --ignore-pnpmfile
pnpm install --frozen-lockfile --offline --ignore-scripts --ignore-pnpmfile
node /absolute/ef-checkout/node_modules/typescript/bin/tsc --project tsconfig.json --pretty false
```

This emits JavaScript and declarations under `output`. The signed campaign
owns serialization of the inert declaration asset, final archive packing and
the exact peer dependency used by its installed Host. It does not accept an
arbitrary author archive or source path through a public API.

To qualify your changed implementation, use a disposable checkout and copy
this project's `index.ts` to
`tests/fixtures/packaged-artifact/review-alternate-author.ts`, retaining its
type-only `./review-contract.js` import. Preserve the fixture's TEST witness:
one `evaluations` increment at actual module evaluation and one `effects`
increment only after a receiver returns `true`. Run the signed campaign above
with a fresh output directory. Leave `EF_QUALIFICATION_INPUT_ARCHIVE` unset for
this new producer run; retained-input mode checks equality with the earlier
producer bytes. The existing harness rebuilds the author from that source,
checks the contract-only dependency closure, and exercises signed invocation
and the actual update. An altered author needs its own result; an earlier
author's receipts do not qualify it.

Package version, carrier schema, point/payload revisions, artifact digest and
runtime generation remain distinct. Follow the
[exact revision transition](core/README.md#adding-an-explicitly-supported-revision)
when an owner changes a contract. The
[current programme](../docs/architecture/plugin-delivery-plan.md#remaining-execution-programme-2026-12-12)
owns release readiness and additional profiles; these private archives provide
no public version range, support window or production Host commitment.

### Reproduce verified Wasm capture and native execution

Continue from a successful signed author/update producer above, retaining its
`EF_ARTIFACT_TOOLS_DIR` and populated `EF_QUALIFICATION_ARTIFACT_DIR`. Leave
`EF_QUALIFICATION_INPUT_ARCHIVE` unset for this producer route. The Wasm command
installs the existing `extension-foundation-node-artifact-0.0.0.tgz`; it does not
build or pack that archive. Select new owned absolute directories outside the
checkout for native build outputs and the fixed corpus:

```sh
export EF_NATIVE_TARGET=/absolute/ef-native-target
export EF_WASM_EXECUTOR="$EF_NATIVE_TARGET/debug/ef-wasm-executor"
export EF_WASM_CORPUS_DIR=/absolute/ef-wasm-corpus
export CARGO_BUILD_JOBS=2
export CARGO_PROFILE_DEV_DEBUG=0
export CARGO_PROFILE_TEST_DEBUG=0
rustup toolchain install 1.97.0 --profile minimal --no-self-update
test "$(rustc +1.97.0 --version | cut -d ' ' -f 2)" = 1.97.0
cargo +1.97.0 test --locked --manifest-path fixtures/extism-native-profile/Cargo.toml --target-dir "$EF_NATIVE_TARGET" -- --nocapture --test-threads=1
cargo +1.97.0 build --locked --bins --manifest-path fixtures/extism-native-profile/Cargo.toml --target-dir "$EF_NATIVE_TARGET"
"$EF_NATIVE_TARGET/debug/ef-wasm-corpus" build "$EF_WASM_CORPUS_DIR"
pnpm qualification:wasm-packed:check
```

The corpus directory must be absent or empty. Generated files remain outside the
native source root because package evidence binds that whole root. The
[native fixture guide](../fixtures/extism-native-profile/README.md#closed-binary-consumer-2026-12-12)
owns the complete ABI, resource configuration, protocol and fixed specimens.
The selected Linux x64 TEST executor pins Extism 1.42.0, Wasmtime 50.0.4 and
Rust 1.97.0. Its `extism-u32-sum-v1` operation accepts two unsigned 32-bit values
in eight little-endian bytes and returns an eight-byte unsigned sum, at most
8,589,934,590. The module digest is checked against the decoded captured bytes
before ABI validation and native construction. The selected pool, stack, fuel
and five-second deadline apply; this is no general plugin ABI or total RSS cap.

The native test command retains the original nine tests and adds ten binary/CLI
tests. The installed campaign separately signs and captures 15 corpus modules,
checks useful arithmetic and refusals, closes its registry before execution,
and checks current authority at the actual effect receiver. Its
`wasm-native-journey.json` records the archive, native executable and corpus
manifest digests. The mandatory
[package workflow](../.github/workflows/package-conformance.yml) runs this
campaign on Node 26.12.1 and Node 24.22.3 with identical archive/binary/corpus
inputs before the artifact proof. A local run qualifies only its recorded
inputs; use the current delivery record for completed hosted evidence.

### Exercise aggregate capacity and orderly active renewal

The signed author/update campaign also runs the maintained
[aggregate consumer](../fixtures/composed-review-consumer/aggregate.ts),
[repeated updates](../fixtures/composed-review-consumer/aggregate-history.ts)
and [active renewal](../fixtures/composed-review-consumer/active-renewal.ts).
Use the same fresh-output producer route above. These cases extend the existing
GM/Effect/LMU Host, and their observations appear in
`composed-review-journey.json` alongside the original disabled restart.

| Selected workload | Observable boundary |
| --- | --- |
| Two independent Host domains, three shared native permits | The real Effect semaphore admits before opening a file; actual retirement restores capacity, and a real exclusive-open failure returns its unused permit |
| One candidate, two retained predecessors, four active invocations | Each LMU limit refuses further admission at its owning boundary while admitted work remains valid |
| Two retained failed attempts; separately, two publication receipts | Exhaustion preserves original handles and receipts; retained history is not a concurrency counter |
| Sixteen replacements using two signed implementations | Seventeen generation/configuration instances perform useful work; all seventeen owned files close, while the borrowed sibling and owner data survive |

The cleanup-debt case fails before closing a real file descriptor. The same
descriptor stays readable and its permit remains occupied; admission and active
checkpoint publication cannot treat that resource as retired. Emergency fixture
teardown physically closes it for test hygiene while preserving the original
incomplete cleanup result.

The successful renewal case first seals admission, drains work and observes all
owned files closed. It persists the enabled selection and sixteen publication
receipts outside removed resource directories. After that process has exited,
a new process restores the same selection, acquires a fresh file and starts
without the former grant. A new explicit grant permits the protected effect;
replaying an old request returns its original receipt without publication. A
new update appends receipt seventeen. This is orderly renewal with preserved
authority history. Arbitrary crashes with surviving native owners and a total
process-memory limit retain their separate owning profiles.

### Exercise catalog persistence and backup recovery

`pnpm qualification:catalog-packed:check` also drives the installed
[custody consumer](../tests/qualification/catalog/custody-qualification.ts).
The existing official TUF reader still owns trust verification. This small TEST
Host serializes one writer, reads the latest accepted record only after acquiring
its exclusive lock, and binds that record to the completed cache inventory.
Its independent protected control directory holds the high-water record, pending
operation and lock; those files are outside the backup.

The campaign observes actual child exits before cache modification, after a
verified candidate is sealed, after publication but before reply, during initial
bootstrap and during an unfinished upstream refresh. Recovery either verifies
the sealed inventory and resumes the original operation or refuses unknown
state. A catalog refusal can still advance TUF metadata; recovery preserves
that high-water state. Replaying an already published operation returns its
original receipt without a second publication.

A fresh restore requires a new operation ID, a current quiescent backup and
the independent protected high-water record. It restores into a new protected
directory and performs an actual official trust refresh. Older backups, changed
or missing files, foreign authority/bootstrap and missing custody refuse.
Stale-lock reclamation belongs to the driver that observed the exact original
child exit and matching lock identity; elapsed time alone is insufficient.

`catalog-qualification.json` retains these observations with the archive pair,
strict TUF and schema-migration results. File sync and atomic rename here cover
the exercised process-interruption boundaries. Power loss, deployment recovery
objectives, production key custody and clock policy remain with
[OD-002](../docs/open-decisions/OD-002-catalog-security-and-offline-operational-parameters.md).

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

For signed artifacts, use the
[author and update campaign above](#reproduce-the-signed-author-and-update-journey)
and the [native profile guide](node-artifact/README.md#run-the-actual-qualification).
GHCR, Harbor, Electron and native Extism each retain the additional prerequisites
and actual checks in the existing plugin qualification workflow; a local
loopback pass does not substitute for them.

### Delivery and failure diagnosis

Use the typed outcome from its owning layer to choose the next action:

| Outcome | Next action |
| --- | --- |
| Author compiler diagnostic | Correct the exported signature or declaration against the installed contract. Keep strict checking; a cast does not establish semantic conformance. |
| `unsupported-required-point-revision` or `unsupported-required-revision` | Check the exact point/payload tuple. Implement a supported contract or have the owner explicitly admit and qualify the new revision; changing a package version does not convert the payload. |
| An entry in `omitted`, such as `unknown-point` or `unsupported-revision` | Handle the declared optional absence in the Host. Inspect the omission separately from denial or invocation failure. |
| `invalid-contribution-payload` | Correct the payload against its owner schema, including when the contribution is optional. |
| `artifact.identity` or `artifact.binding` | Check the immutable digest, target, scope, contract, revision and known loader binding against the selected artifact. |
| `artifact.closure` | Check the closed blob digests and the supported self-contained ESM format; runtime contract imports are not supported in this profile. |
| `artifact.denied`, receiver `false`, or `boundary-closed` | Respect the current authority or closed admission at that layer. The responsible Host decides whether a later operation is authorized; no automatic retry grants access. |
| `ArtifactCleanupError` | Preserve the owned cleanup location and original verification error for Host recovery. Cleanup debt is not completed retirement. |
| Native `module-digest-mismatch`, `unsupported-abi`, or `initialization-forbidden` | Supply the captured module descriptor's digest and unchanged bytes; correct the producer to the closed ABI in the native fixture guide before qualifying new bytes. |
| Native `input-contract`, `output-contract`, or `fuel-exhausted` | Check the exact eight-byte operation and finite workload. Preserve the refusal; a resource-profile change requires its own native and installed qualification. |
| `attempt-capacity` or `receipt-capacity` | Preserve the retained history. Orderly active renewal can start a new process's attempt history only after old ownership closes; it retains publication receipts and does not replenish receipt capacity. |
| `retained-native-ownership` | Keep cleanup debt and occupied permits visible. Do not publish an active checkpoint until the original owner proves physical closure. |
| Custody `writer-busy`, `recovery-required`, `backup-stale`, `wrong-custody`, or `inventory-mismatch` | Preserve the original cache and protected control state. Follow the maintained custody route; use a new operation ID for a fresh restore, and never clear trust state or reclaim a lock based only on age. |

The [core outcomes](core/README.md#common-payload-contract-outcomes) and
[artifact failure semantics](node-artifact/README.md#failure-and-resource-semantics)
remain the detailed references. Trusted module initialization failures and the
review contract's formatter/receiver exceptions propagate unchanged; they need
not be `ArtifactError` values.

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
