# Artifact planner

<!-- cspell:words rustup -->

`@extension-foundation/artifact-planner` turns a finite authenticated release
snapshot into an exact artifact lock or an explicit refusal. It is a provisional
`0.x` ordinary library under
[ADR-0017](../../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md),
published to npm under
[ADR-0020](../../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
(`npm install --save-exact @extension-foundation/artifact-planner`; see the
[package releases guide](../../docs/architecture/package-releases.md)).
It reuses the qualified PubGrub/WASM candidate; it introduces no second solver,
registry, installer, grant store, GM composition graph or LMU update operation.
A stable plugin SPI and real product integration remain outside this package's
admitted scope. Actual source-bound qualification and
protected delivery status belong to the
[plugin delivery plan](../../docs/architecture/plugin-delivery-plan.md).

## Public API and ownership

The public root exports `createArtifactPlanner`, `artifactPlannerPolicy`,
`readReleaseManifest`, `releaseManifest`, `releaseFrom` and `affectedChain`,
with the corresponding planner, release and result types.
`releaseFrom(manifest, digest)` derives a release from a plugin manifest, with
target `any`. `affectedChain(releases, changed)` keeps only the releases linked
to a changed plugin. A plan over that chain must narrow `plugins`, `roots`,
`peerBindings` and the `prior` lock to the same IDs, otherwise locked plugins
outside the chain are reported as removed.
The only additional export is the `./solver.wasm` asset. Solver ranks, raw engine
methods and implementation modules are private.

Importing the root does not read a file, fetch metadata, compile WASM, construct
an instance or start a Worker. The explicit asynchronous factory compiles and
instantiates its argument; the returned frozen object exposes synchronous
`plan(input)`. Supply unchanged `./solver.wasm` bytes from the **same admitted
package/version**. This parameter lets the Host own asset transport; it does
not admit arbitrary WASM. Compilation, start functions and calls of other WASM
bytes have no claimed resource or termination bounds.

A Node Host can load the admitted asset explicitly:

```ts
import { readFile } from "node:fs/promises";
import {
  createArtifactPlanner,
  type PlannerInput,
} from "@extension-foundation/artifact-planner";

const asset = new URL(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm"));
const planner = await createArtifactPlanner(Uint8Array.from(await readFile(asset)));

export function selectArtifacts(input: PlannerInput) {
  return planner.plan(input);
}
```

A browser Host supplies bytes obtained through its own asset pipeline. The
package never selects a URL or retries a different source. The planner has no
Worker pool, cancellation mechanism or hidden lifetime manager. When physical
stop is required, the Host puts the synchronous operation in its existing
Worker boundary and awaits that owner's actual closure. The Node and Chromium
qualification harnesses exercise real work, termination and discarded late
replies; those observations are not a production latency guarantee.

## Finite data contract

`PlannerInput` explicitly identifies its policy, snapshot, finite release
window, completeness, scope, target, current Host revision and desired roots.
It supplies captured release manifests, bundles, capabilities, explicit peer
bindings, extension-point compatibility and permitted add/remove/replace/rebind
changes. A prior lock also carries its exact policy identity. Unknown input or
prior policy refuses with `unsupported-policy` before invoking the solver;
there is no guessed schema migration.

The supported policy is `extension.artifact-planning/v3`. It binds one version
per plugin identity/target/scope, the exact locked PubGrub revision, SemVer 7.8.5
and the adapter semantics into the canonical result. A successful result has
frozen exact publisher/id/version/target/digest entries, explicit optional
outcomes and the allowed delta. Reading those locked digests later does not
perform another resolve. Catalog changes cannot mutate an existing lock.

### Optional capability routing

An explicit `peerBindings` entry selects the sole source for that optional
capability. The provider must already occur in the selected artifact closure;
optionality never installs it. If no explicit binding exists, the planner
inspects only the Host capability inventory. Unrelated selected providers are
not discovered automatically.

| Selected route | Optional result |
| --- | --- |
| Explicit selected peer with a compatible capability | `bound`, with that plugin provider |
| Explicit selected peer with an incompatible capability | `incompatible`, with that plugin; no Host fallback |
| Explicit peer is not selected or does not provide the capability | `absent`, without a provider; no Host fallback or automatic installation |
| No peer binding and a matching Host capability | Host route, with its own `bound`, `incompatible` or `denied` result |
| No peer binding and no matching Host capability | `absent`, even if an unrelated selected plugin provides it |

A compatible present route appears as `denied` when its capability is in the
Host-supplied denied set. Availability and this diagnostic still grant no
execution authority; the actual receiver checks current permissions.

`OptionalBinding.provider`, when present, is a frozen tagged value:
`{ kind: "host" }` or `{ kind: "plugin", id: "publisher/plugin" }`.
This distinguishes a plugin literally named `Host` from the Host itself.
The result rows and nested provider values are immutable, and the canonical
result records the same selected route.

Changing or removing a peer mapping against a prior lock uses the existing
`changes.rebind` allowance. A compatible Host does not bypass that check.
Required peer dependencies retain their separate explicit-root rule; an
optional route may refer to an already selected transitive dependency.

### Retained optional routing

Policy v3 retains the explicit peer-first optional capability routing of v2.
The exact owner-bound point migration is described below. Earlier policy
identities are refused rather than silently upgraded.

### Captured manifests and execution boundaries

`readReleaseManifest(encoded, digest)` decodes closed, bounded inert JSON and
receives the verified artifact digest separately. Extra keys, malformed fields
and invalid digests refuse; the manifest cannot assert its own digest. The
planner checks captured release facts against these decoded bytes. Authenticity
of those bytes, catalog routing and current permission remain with their owners.
Compatibility, optional availability and requested permissions never grant
execution authority or inherit grants along dependency edges.

The Host may list several exact revisions of one extension point. Each
`id`/`revision`/`dataContract`/`dataRevision` tuple is unique and its operations apply only to that tuple;
support at another revision is never inherited. A duplicate complete tuple
refuses with `ambiguous-provider`, and a revision that is not a positive safe
integer refuses with `invalid-point-revision`, before the solver runs.

The caller supplies byte, candidate, package, edge, depth, solver-turn and
diagnostic budgets. Incomplete metadata, stale Host revisions, conflicting
coordinates, unsupported ranges, incompatible peers, selected cycles,
unauthorized deltas and exhausted budgets refuse. A selected cycle is a bounded
unsupported result, not a proof that every alternative is unsatisfiable. Invalid
WASM and unexpected engine/runtime failures reject or throw; they are not
rewritten into a successful plan. The caller retains input admission, effect
authority, instance replacement and outstanding-work ownership.

## Build and package profile

The official Foundation 4.0.3 ordinary TypeScript scaffold remains provenance.
ADR-0017 admits only this package's additional build step, portable WASM type
libraries and `./solver.wasm` export. It does not extend Foundation's recipe or
create another scaffolding system.

The ordinary compiler emits strict JavaScript and declarations. `tooling/build.ts`
uses `node-or-bun` to build the locked Rust 1.92.0 `wasm32-unknown-unknown`
target, then the exact esbuild input bundles the public root and SemVer. Build
inputs, licenses and wrapper source live under `solver/`; the archive includes
WASM, declarations, notices and required source/license material under `dist`.
No installed-package script downloads or builds a runtime artifact.

SemVer is an ordinary exact production dependency because maintained source
imports it. The public root also bundles it for direct browser portability.
The installed-consumer check verifies the exact `semver@7.8.5` and same-candidate
`@extension-foundation/core` dependency closure;
it does not claim a package without runtime dependencies. Engineering Foundation,
TypeScript, the bundler and process tooling are development dependencies only.

From the repository root, with its pinned Node/pnpm installation:

```sh
rustup toolchain install 1.92.0 --profile minimal --target wasm32-unknown-unknown
pnpm --dir packages/artifact-planner check
pnpm --dir packages/artifact-planner pack --pack-destination /absolute/archives
```

Set `CARGO_TARGET_DIR` to an owned external cache when reusing Rust build output
across ordinary clean/prepack operations. Without that setting, build output
stays in the package's ignored `.cache/cargo` directory. Generated output and
dependency caches do not become source-proof inputs.

## Actual qualification route

The maintained [installed harness](../../fixtures/pubgrub-wasm-spike/README.md)
uses one packed archive in cold Node and Chromium consumers. It checks the
curated runtime root, inert import, strict declarations without Node globals,
private-path refusal, exact installed dependency/asset identities, malformed
WASM refusal, semantic corpus and actual Worker custody. Node 24 reuses the
Node 26 archive rather than building another identity. A separate outer fixture
joins installed catalog facts, this planner's exact result and the installed
artifact verifier before a current-authority useful effect.

Historical spike receipts do not qualify this new package identity. The
package's own successful producer and authenticated source/artifact evidence,
all required CI and protected review remain the delivery criteria.

## Owner-bound point planning (policy v3)

Policy `extension.artifact-planning/v3` replaces the v2 Host union lookup with
release-specific point offers and requirements. `pointOffers` contain
`{ point, revision, operations, dataContract, dataRevision }`. `pointRequirements`
contain `{ contributionId, owner, point, revision, operation, dataContract, dataRevision, optional }`;
`owner` is `{ kind: "host" }` or `{ kind: "plugin", publisher, id }`.
Host `points` retain `id` and also require `dataContract` and `dataRevision`.
The packaging owner derives requirements from the exact bound contributions;
the planner never guesses ownership from a point name. Publisher namespace
admission remains with the authenticated metadata owner.

For example, an old manifest used `extensions: [{ point: "checks", revision: 1,
operation: "add" }]`. Its provable interpretation is a Host requirement only.
Repackage it as `pointOffers: []` and `pointRequirements: [{ contributionId: "check", owner: { kind:
"host" }, point: "checks", revision: 1, operation: "add", dataContract: "check",
dataRevision: 1, optional: false }]`, after confirming the data contract.
A plugin requirement instead names its authenticated publisher and artifact ID.
Legacy manifest fields are rejected; retained historical bytes stay unchanged.

Each mandatory plugin requirement becomes a dependency of that exact consumer
candidate in the existing solver. All requirements intersect on one provider
release, including its publisher, target and data tuple. Existing `requires`
ranges further restrict that choice. An unselected consumer candidate imposes
no constraint. Every mandatory plugin owner must have exactly one explicit
`requires` range for that ID, or planning refuses with `missing-owner-range`.
An explicitly supplied `*` is a range; none is inferred. Optional requirements never install or constrain a provider;
a missing provider or exact point revision yields an `absent` binding. An absent data binding for a supported operation yields `binding-absent`.
For mandatory requirements, missing compatibility or a forbidden operation yields `unsatisfiable`, for Host and plugin owners alike. Optional Host requirements with a forbidden operation also yield `unsatisfiable`. For an optional requirement against a selected plugin, a forbidden operation or wrong publisher refuses with `incompatible-point-binding`.

Successful results include frozen `pointBindings` with the exact `consumer`,
`requirement`, plugin `provider` whenever selected, and `bound`/`absent` status; these are
also in the canonical result. A v3 prior lock must retain these rows. For a consumer present in both the prior and selected installation, a changed owner route, contribution binding tuple or bound/absent status requires
`changes.rebind` and produces a `rebind` delta. Installing or removing a consumer uses `changes.add` or `changes.remove` without redundant rebind permission. Exact artifact
version/digest changes use `changes.replace` alone only when resulting binding route identities and statuses are unchanged; changed point support or status also requires rebind. Publisher identity cannot be replaced under an existing installation.
Both v1/v2 inputs and prior locks refuse with `unsupported-policy` before solving.
Rebuild from current verified facts and review the complete plan; relabeling an
old lock is not migration. The solver bytes and contribution `schemaVersion: 2`
are unchanged. Integration readers must migrate their closed manifests, Host
point inventories, canonical result readers and retained prior locks together.

Several offer rows may share a point ID and revision when their exact data
contracts differ. Each row's operations are unique and apply only to that row;
operations never combine with another row's data contract. Duplicate full data
tuples refuse with `ambiguous-provider`, for Host inventories and releases alike.
Stored prior bindings are closed records: malformed rows and lock coordinates
outside the retained entries refuse with `invalid-prior-point-bindings` before
solving. When the exact historical release remains in the finite window, its
requirements and bound provider offers must also agree. Historical facts outside
that window remain the Host's authenticated retained-evidence responsibility.
Equivalent object key order does not require renewed binding consent.

Each requirement has the signed declaration's unique `contributionId`; duplicate
IDs within one release refuse. Every absent row requires `reason` equal to
`owner-absent`, `point-absent` or `binding-absent`; bound rows forbid a reason.
Plugin omission rows retain their exact selected provider when one exists.
Host rows retain `hostRevision` directly, including omissions. An unchanged
`expectedRevision` refuses a changed Host snapshot; a deliberate fresh replan
records the new revision without claiming an artifact replacement or route change.
The Host still binds consent and activation to that complete new plan.

A plugin ID has one publisher across the entire finite candidate universe.
Namespace ambiguity refuses with `ambiguous-publisher`; publisher changes against
a prior installation refuse with `publisher-change-forbidden`, even with replace
permission. Within a consumer, the same point/revision cannot name different
owners, including an absent optional owner (`ambiguous-point-owner`). These checks
precede the solver. Prior bindings and omissions remain closed and exact, including
contribution IDs, reasons and Host revisions; previous unreleased v3 shapes are
not silently completed with guessed fields.

For optional data compatibility, the requested operation's support for the
contract ID takes precedence over revisions offered by other operations.
An unsupported revision on that operation yields `binding-absent`, even when
another operation offers the requested revision. A contract ID offered only by
another operation is forbidden, even when its revision also differs.

Operation values use Core's public `ContributionOperation` type and
`isContributionOperation` guard. Both release offer/requirement decoding and
Host point admission reject values outside that shared vocabulary before the
solver runs. Malformed Host operation collections refuse with
`invalid-point-operations`. Core owns the vocabulary; the planner owns selection
and never turns a recognized operation into permission to execute it.
Independent packed consumers supply both matching Core and planner archives;
qualification never resolves an older registry Core for this dependency.
