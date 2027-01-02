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
| `@extension-foundation/host` | `installations` | [Shared plugin Host](host/README.md) |
| `@extension-foundation/kit` | `packing` | [Author kit and commands](kit/README.md) |

[ADR-0016](../docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
owns the original core and node-artifact pair.
[ADR-0017](../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md)
adds only the two catalog packages and artifact planner. All five are `0.x`
ordinary libraries with reviewed official Foundation scaffold plans, selected for
npm publication under [ADR-0020](../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md).
The shared Host ([ADR-0024](../docs/decisions/0024-shared-plugin-host-and-six-actions.md))
and the author Kit ([ADR-0030](../docs/decisions/0030-author-kit-package.md)) join
them in the intermediate `0.3.0` release under
[ADR-0033](../docs/decisions/0033-intermediate-public-release-of-host-and-kit.md).
Install, update, migration and the verified compatible set are in the
[package releases guide](../docs/architecture/package-releases.md), and
[the consumer project guide](../docs/architecture/consumer-project.md) shows one
clean project that installs and uses the released packages.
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
archives and exercises their public contracts in disposable consumers. npm
releases publish exactly those archives; real product integration and catalog
service rollout are not implied.

## Adoption record

`@extension-foundation/core` (features `contract` and `manifest`) and
`@extension-foundation/host` follow profile E, embedded library, of the
[Universal SDK Standard](https://github.com/agent-teams-ai/.github/blob/main/docs/universal-sdk-standard.md).

| | `core` | `host` |
| --- | --- | --- |
| Public entry points | The package root | The package root, type exports only: storage, plugin files, capabilities and the calling subject |
| Verified | Strict type checks of the author types with intended type errors, a program without DOM types, unit tests of descriptions, manifest schema and canonical JSON | Build, type checks, and that the root types reach no `effect` import |
| Not verified | An independent consumer that calls these two features from the packed archive (it installs and its root declarations compile there); a runtime that loads a plugin | Any behavior: the package holds ports only; installation of a packed archive |
| Status | Published on npm | Published from `0.3.0` |

Verified locally with Node 26.15.1 and TypeScript 7.0.2 through `pnpm check`.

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
| Author, sign, install and invoke a useful test plugin | [Standalone author kit](#build-a-contract-only-review-author), [maintained producer](../tests/qualification/artifact/author-host.ts), [artifact guide](node-artifact/README.md) | Own source outside EF, pure semantic contract, strict check/pack, actual signature/digest verification and the installed GM/LMU journey |
| Update an installed plugin through GM, Effect and LMU | [Composed installed Host](../tests/qualification/artifact/composed-host.ts), [review journey](../fixtures/composed-review-consumer/journey.ts) | Actual A-to-B operation, held A work, incompatible B refusal, sibling preservation, disable/remove and orderly reconstruction in a fresh process |
| Join catalog, planning and verified execution | [Joined installed consumer](../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts), [artifact campaign](../tests/qualification/artifact/packed.qualification.ts) | Public package boundaries join through a disposable Host; catalog facts do not grant an effect |
| Capture a signed Wasm module and execute one bounded operation | [Wasm capture guide](node-artifact/README.md#verified-wasm-capture-and-native-consumer), [installed native campaign](../tests/qualification/artifact/wasm.qualification.ts) | Exact captured bytes reach the selected native ABI; useful output, current receiver authority and actual process exit are checked separately |

The author journey removes its producer directories before the consumer runs.
Copy a small contract/example as the starting point for an experiment; do not
import qualification helpers into a production package. Product semantics,
grants, canonical state and complete update operations keep their actual owners.

### Install local archives in a disposable consumer

Once published, versions install from npm by name. To try source changes,
pack the built packages from this repository into an existing absolute directory:

```sh
mkdir -p /absolute/ef-archives
pnpm --dir packages/core pack --pack-destination /absolute/ef-archives
pnpm --dir packages/catalog pack --pack-destination /absolute/ef-archives
pnpm --dir packages/node-catalog pack --pack-destination /absolute/ef-archives
```

In a separate empty directory, create an ESM `package.json` with `private: true`.
For the catalog pair, use the exact archives both as direct dependencies and as
the Node adapter's catalog dependency:

```json
{
  "name": "ef-disposable-consumer",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "@extension-foundation/catalog": "file:/absolute/ef-archives/extension-foundation-catalog-0.1.0.tgz",
    "@extension-foundation/node-catalog": "file:/absolute/ef-archives/extension-foundation-node-catalog-0.1.0.tgz"
  }
}
```

For this pnpm consumer, add the explicit override in `pnpm-workspace.yaml`:

```yaml
packages:
  - .
overrides:
  "@extension-foundation/catalog": "file:/absolute/ef-archives/extension-foundation-catalog-0.1.0.tgz"
```

Run `pnpm install` once to create that disposable consumer's lock, then
`pnpm install --frozen-lockfile` for repeat installation. The published TUF
dependencies still require ordinary registry access on a cold cache. The
override keeps the local catalog archive instead of the registry version; it
does not bypass package integrity. Use only the public roots and the planner's
documented asset export, never `packages/*/src` or a private `dist` import.
The repository's automated installer additionally checks the complete locked
dependency graph and archive integrity before execution.

### Package versions and supported formats

The five packages follow the `0.x` npm release policy for admitted archives. A package
version names the code; the following version fields describe different data
boundaries:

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

Use the generated **review-authoring-kit-v1** development profile. The
`review-authoring-kit.tgz` artifact contains the pure semantic contract, the
exact private EF/GM/LMU cohort, a compiled version of the existing disposable
Host, frozen development tools and a plain starter. No EF checkout or TEST
global is required. It is a private development artifact for Review/Quota;
it does not publish a new production package or stable product SPI.

Obtain the kit from the matching successful `qualified-extension-packages`
workflow artifact and retain its source/digest evidence. Use Linux x64, Node
26.12.1 and pnpm 11.20.0. Unpack into a new owned directory, install the frozen
development dependencies and the checksum-pinned native tools:

```sh
mkdir /absolute/review-kit
tar -xzf /absolute/downloads/review-authoring-kit.tgz -C /absolute/review-kit
cd /absolute/review-kit
pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile
node install-native-tools.mjs "$PWD/native-tools"
cp -R starter /absolute/my-review-project
pnpm --dir /absolute/my-review-project add --save-dev --offline --ignore-scripts --ignore-pnpmfile \
  /absolute/review-kit/archives/ef-qualification-document-review-contract-0.0.0.tgz
node review-author.mjs --help
```

The copied starter is an ordinary private ESM project with its own strict
`tsconfig.json`. Its only semantic dependency is the actual local contract
archive, so the original project also resolves types in an editor. The kit
compiler and Host dependencies stay outside its lockfile. Edit `src/index.ts`
and ordinary local TypeScript helpers. The starter uses type-only imports from
`@ef-qualification/document-review-contract` and implements these ports:

```ts
import type {
  QuotaPlugin, ReviewPlugin,
} from "@ef-qualification/document-review-contract";

export const review: ReviewPlugin["review"] = (title, settings, format) => {
  if (title.length <= settings.limit) return null;
  const finding = `Title length ${title.length} exceeds ${settings.limit}`;
  return format === undefined ? finding : format(finding);
};

export const publishFinding: ReviewPlugin["publishFinding"] =
  (finding, receive) => receive(finding);

export const admitQueue: QuotaPlugin["admitQueue"] =
  (queue, occupied, settings) => ({
    allowed: settings.queues.includes(queue) && occupied < settings.capacity,
    free: settings.capacity - occupied,
  });
```

Check the original editable project, then run the complete author journey
with a new output directory:

```sh
node /absolute/review-kit/node_modules/typescript/bin/tsc \
  --project /absolute/my-review-project/tsconfig.json
node review-author.mjs \
  --source /absolute/my-review-project/src \
  --output /absolute/my-review-result \
  --tools /absolute/review-kit/native-tools
```

Relative paths resolve from the current working directory. Point `--source`
at the source directory containing `index.ts`, such as your project's `src/`,
rather than at its dependency directory. This profile captures at most 32
implementation `.ts` files, 512 KiB of source, 256 directory entries and eight
directory levels. Those limits belong to the development kit, not all EF
plugins. Non-TypeScript ordinary files do not become executable inputs;
project package/build scripts are not read or executed. Ambient declarations,
symlink aliases, outside source/declaration dependencies and external runtime
imports are refused by this profile. Broader dependency support needs its own
explicit profile, not a hidden install step.

The command performs strict TypeScript compilation against the installed
semantic declarations with no EF, GM or Node ambient types. It then bundles
only captured local emitted modules, packs the exact executable, and signs
and captures it through the disposable loopback registry. The installed Host
runs the owner's 11 Review and three Quota semantic cases on those verified
bytes, followed by the existing GM/Effect/LMU lifecycle. That journey covers useful invocation, rejected
incompatible replacement, retained A work while B serves, disable/remove and
the selected orderly restart/cleanup behavior. The existing Host owns its
resource/effect observations; authors do not implement `efReviewWitness`.

Success produces `ef-qualification-external-review-author-0.0.0.tgz` and
`authoring-evidence.json`. Keep both with the kit/source identity when reviewing
an implementation. After acquiring its new output directory, a failed run exits nonzero and
produces `authoring-failure.json`; it does not establish successful
qualification. Invalid command usage or an unavailable output directory fails
before that report can be written.
Do not reuse another implementation's receipts or call a previous successful
output evidence for changed source.

The Review contract specifies UTF-16 code-unit length, `null` when within the
limit, one optional formatter call only for a finding, one receiver call and
unchanged exception identity without retries. Quota has distinct declared-queue,
capacity and free-slot behavior. A copied starter is a useful starting point;
copying it is not evidence of an independently authored implementation.

The three exported functions and the formatter/receiver callback types declare
`this: void`: their caller supplies no meaningful receiver. Export an ordinary
function or closure. If an implementation uses a class instance, export its
explicitly bound method, for example `instance.review.bind(instance)`, with the
declared `ReviewPlugin["review"]` type. Do not depend on a Host calling an
export as a method of its module namespace. Bound methods retain their own
receiver; the ordinary caller does not replace it. The semantic checks exercise
both function calls and callback invocation rules.

The semantic package deliberately exports no contribution carrier. The outer
EF declaration profile imports the existing root `PointContribution` and owns
inert point/payload settings. The optional GM descriptor and the selected LMU
command/result facade are separate profiles; their revisions are not aliases
for each other. See the [contract and release research](https://github.com/agent-teams-ai/extension-foundation/blob/main/docs/research/plugin-author-contracts-and-independent-development.md)
for the role/change matrix and public release exits.

Package version, carrier schema, point/payload revisions, artifact digest and
runtime generation remain distinct. Follow the
[exact revision transition](https://github.com/agent-teams-ai/extension-foundation/blob/main/packages/core/README.md#adding-an-explicitly-supported-revision)
when an owner changes a contract. The kit supports trusted cooperative
Node/ESM development, not arbitrary hostile JavaScript, a production Host,
crash recovery or a stable public support window. The retained LMU dependency
is the exact archive and digest recorded in this kit's `kit.json`. A newer LMU
change requires an explicit cohort update and affected qualification.

#### Use the first reviewed npm dependency profile

The default command still accepts only local TypeScript runtime inputs. An
ordinary author can also select the separate pure-JavaScript dependency profile
`--dependency-profile strip-ansi-v1`. It admits precisely `strip-ansi@7.2.0`
and its transitive `ansi-regex@6.3.0`, both MIT, from the integrity values
already retained in the reviewed repository lock. This is a useful finite
example of npm-backed authoring, not a promise to accept every npm package.

In the copied starter, an author can import `stripAnsi` from `strip-ansi` and
check that a queue identity is plain text before testing its membership.
Run the same CLI with the additional profile option:

```sh
node review-author.mjs --source /path/to/author/src --output /path/to/new-result \
  --tools /path/to/native-tools --dependency-profile strip-ansi-v1
```

Keep the returned archive and evidence together. The kit resolves a fresh
lock without running package scripts or user hooks, checks the complete
dependency closure and archive integrity against the pinned profile, then
installs with the verified frozen lock. It checks actual public TypeScript
declarations and esbuild inputs, bundles the two packages into a self-contained
module, preserves their license notices and reuses the signed installation,
invocation, replacement and restart qualification. The author report records
the exact lock, package integrity, license and bundled-input digests. It does
not grant execution permissions or support undeclared, external runtime,
native addon or build-script dependencies.

### Integrate the selected Review Host profile

An ordinary semantic author needs only the contract and author route above.
An integrator selecting this existing private TEST Host also selects these
independent bindings. The same ID string or revision number in two rows does
not make their meanings interchangeable.

| Boundary | Current supported choice | Owning contract |
| --- | --- | --- |
| EF contribution carrier | Schema 2 | Inert structural facts |
| Review point / settings payload | `document/review@1` / `document/review-rule@1` | Supported Add operation and validated `{ limit }` |
| Quota point / settings payload | `scheduler/admission@1` / `scheduler/quota@5` | Queue and capacity settings |
| Executable artifact ABI | `document/review-rule@2`, loader `document-review-v2` | Selected receiver-free executable entry |
| GM Review descriptor | `document/review-rule@2` | Exact provided callable contract |
| LMU application facade | `fixture/review-invocation@2` | Flat command/result and admitted invocation lifetime |

The new executable/GM revisions remove the ambiguous receiver behavior of the
previous private profile. The new facade revision separately fixes input
ownership. Obtain the matching exact kit/cohort; do not mix older private
archives merely because their package version is also `0.0.0`. The signed old
ABI is a refused control, not an automatically adapted implementation.

The current application facade synchronously copies `title` and `publish` at
its ModuleEntry, before the first suspension. Later edits to the caller's object
cannot change that invocation. This is a flat Review DTO guarantee; LMU does
not copy arbitrary argument graphs. Results are detached strings/booleans, and
the synchronous formatter/receiver callback may not be retained for later work.

Capture retains immutable encoded signed contribution data. Explicit Host
configuration is separately validated and captured into the selected closure.
Changing configuration uses the existing replacement path; mutating a parsed
copy cannot rewrite the admitted signed defaults. The Host remains responsible
for current authority at the actual receiver, including while older work drains.

Generation IDs are local to their activation domain. The native TEST owner
includes the actual preparation domain and generation in its physical key,
retains the original FileHandle/close flight and preserves borrowed siblings.
This domain scope does not imply hostile-code isolation or generic crash reuse.
See the [integration decisions and migration](https://github.com/agent-teams-ai/extension-foundation/blob/main/docs/research/plugin-author-contracts-and-independent-development.md#integration-evolution-follow-through-2026-12-12)
for the controlled failures, comparison and boundaries of the current evidence.

### Start a project-owned plugin integration

The kit produced for this project-integration source also contains an independent
`project/` source packet. Copy that directory out of the kit before installing
it. Its own manifest and frozen lock select LMU `0.4.0`, the three EF archives
used by this profile, the pure Review contract, GM and Effect. The original kit
continues to qualify its separate LMU `0.2.0` TEST Host. Neither installation
may satisfy imports for the other.

```sh
cp -R review-authoring-kit/project ./my-plugin-host
cd my-plugin-host
pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile
pnpm check
pnpm build
```

Use the packet's pinned pnpm and selected Linux x64 Node `24.22.3` or
`26.12.1`. The result is ordinary editable TypeScript in `src/` and its compiled
`dist/` output. It imports actual public EF, GM, Effect and LMU roots; it does
not import a generated TEST Host or candidate-admission package. The pure
semantic author still needs only its own contract. This source reference is
separate from the publication and support policy for EF libraries.

| Project integration step | Existing owner and concrete input |
| --- | --- |
| Capture desired installation | `captureProjectBasis` copies installation, domain, scope, target and desired/configuration revisions before suspension |
| Select signed artifacts | `selectProjectReview` verifies actual artifacts, reads their signed release metadata and runs the existing planner over the complete captured inventory |
| Bind the selection | Explicit artifact bindings cover the exact selected coordinates; literal GM declarations map the one supported Review provider to the project operation |
| Start the Host | `createProjectReviewPorts` resolves candidates from project-owned selected state; `createProjectReviewHost` retains initial custody before preparation |
| Add or configure later | Plan a new selection, retain it in the project's existing state, and submit its exact candidate to the ordinary LMU runtime |
| Publish and perform effects | The project authority compares expected head and captured basis in the same publication operation; the receiver checks current grants and active candidate when applying the effect |
| Close or remove | Observe the original LMU outcome and cleanup report, wait for admitted work, and remove only resources whose original owner confirms closure |

The copied owner is an editable single-process reference with finite receipts,
not a durable permission or installation store. Connect the ports to the
project's existing ownership model. A configuration-only change gets a new
closure identity even when artifact bytes stay the same. Another installation
gets an independent resource namespace even if local domain and generation
names match. Selection of another release after startup does not require a
second registry or an update coordinator.

The supported graph is deliberately narrow: one Review execution provider with
the maintained two-point metadata profile, optionally one inert artifact
dependency. Unmapped runtime requirements, permissions or contribution shapes
are refused before evaluation. Adding a concrete capability later means
extending its owner contract and literal composition, then qualifying that
path. Artifact dependency edges do not automatically become callable GM slots.
Quota metadata is compatibility-checked and retained; this graph does not
invoke a scheduler or enforce a quota on Review calls. The separate author
conformance journey exercises `admitQueue` and its three semantic cases.

The detailed source guide ships as `project/README.md`; its
[repository copy](../fixtures/composed-review-consumer/README.md) explains
bootstrap failure, original cleanup retention, current receiver authority and
the optional PostgreSQL connection boundary. The joined qualification executes
the copied source with actual signed A/B artifacts, actual planner selection,
configuration-only replacement, in-flight A, stale publication refusal,
independent installations and failed initial cleanup. The retained-kit consumer
repeats that journey after the producer is removed, with a separate frozen
installation. PostgreSQL crash recovery and product-specific consent flows
are not claimed by this ordinary source packet.

### Reproduce verified Wasm capture and native execution

Continue from a successful signed author/update producer above, retaining its
`EF_ARTIFACT_TOOLS_DIR` and populated `EF_QUALIFICATION_ARTIFACT_DIR`. Leave
`EF_QUALIFICATION_INPUT_ARCHIVE` unset for this producer route. The Wasm command
installs the existing `extension-foundation-node-artifact-<version>.tgz`; it does not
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

Every additional package requires an accepted package-specific ADR, a line in
`architecture/package-catalog.json` and in
`architecture/package-policy-catalog.json` with the same ID, and its boundaries in
`architecture/foundation/source-dependencies.yaml`
([ADR-0027](../docs/decisions/0027-release-platform-packages-from-checked-archives.md)).
The policy line selects `library` or `platform` checks, lists the features and says
whether the package is released. Package registration does not transfer module
semantic ownership to Foundation; that separate extraction requires two
independently authored consumers, cross-consumer conformance, and an accepted
extraction decision.

Do not add placeholder packages or empty DDD layers. A `library` package must use
the deterministic scaffolding plan, review, apply, and recovery workflow documented
in the architecture overview; a `platform` package does not.

### Optional title-rule TEST author supplement

A producer may pass an explicit `titleAuthoring` snapshot and the standalone
CHAIN contract archive to the existing authoring-kit builder. The supplement
binds its files and exact contract archive to the parent kit manifest. The
ordinary review authoring profile retains its own semantics.

From the generated kit directory, use:

```sh
node review-author.mjs --title-profile discover --scope <test-scope> --revision <snapshot-digest>
node review-author.mjs --title-profile describe --scope <test-scope> --revision <snapshot-digest>
node review-author.mjs --title-profile check --scope <test-scope> --revision <snapshot-digest> --metadata <declarations.json>
```

Discovery returns bounded selected-release facts, including target and the matched
snapshot revision. A requested revision mismatch refuses; there is no `fresh` field.
An incomplete snapshot does not establish absence. The contract-only archive
and typed starter in `title-authoring/` let an author work without Host sources.
When an existing setting suffices, discovery recommends configuring that rule.

`create --input <author-input.json>` uses the named owner binding to emit metadata.
`check` validates those actual bytes and reports their digest. When a separate
qualified TEST endpoint is supplied, `check --metadata <declarations.json> --source <rule.wat> --operation <id>`
explicitly prepares a signed candidate. `preview`, `try` and `update` then address
that same candidate; preview performs no compilation or invocation. `explain`
maps scoped refusal codes to repair instructions. Preparatory kits without configuration
report executable actions as unavailable.

Executable title authoring emits a separate `title-author-facing.tgz` containing
public contract material, a harmless WAT starter, a thin generated CLI and the
hash-bound finite TEST endpoint. It includes neither Host TypeScript sources nor
the legacy runtime. The independently installed runtime retains the exact LMU cohort recorded in its
endpoint facts. The CLI is built against the actual candidate Core archive.

The `review-author.mjs --title-profile` commands above return action facts
without a measurement object. The separate title-only `review-title-author.mjs`
wraps normal results
with per-invocation `measurement.authorToolCalls: 1` and `measurement.factBytes`.
These are not independent-agent totals. Overall tool calls, fact bytes, model
context size and manual fixes are recorded separately by the trial operator.
These deterministic
operations make no model inference or independent-agent acceptance claim. Final
acceptance uses frozen archive bytes, three synthetic BUG-title examples and an
independent cold writer.
