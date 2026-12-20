---
id: architecture.point-compatibility-migration
type: architecture
status: proposed
owner: architecture
summary: Migrates exact-only contribution consumers and prior planner policies without rewriting historical artifacts.
---

# Point compatibility migration

## Scope and compatibility

[ADR-0021](../decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
authorizes this coordinated 0.x migration, refined by
[ADR-0022](../decisions/0022-complete-point-binding-and-author-snapshot-semantics.md).
The Core API removal and planner policy/manifest change are separate breaking changes. Node artifact also adds
a required Wasm handle method, treated as a public type break. Neither changes the
meaning or bytes of already-modern schema-2 contributions. Historical package
archives, signed artifacts, qualification packets and accepted ADRs remain
unchanged. A release is still subject to [ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md).

The [retained premature local ADR candidate](../research/evidence/adr23-premature-local-candidate-20261220.md.txt)
is immutable historical evidence, including its original relative links. In that
copied TXT, the verification link retains its former source-relative location;
use the [current verification record](../research/title-rule-test-verification-2026-12-20.md)
for navigation. Do not repair that bound snapshot or reinterpret it as accepted
current authority.

## Core authors and receivers

Replace `matchContributions` with `matchPointContributions` and use
`contributionsForBinding` to select an already validated owner binding without
revalidating. Replace removed legacy result/selection/failure types with the
corresponding point types from the public root. `OwnerContract` remains shared.

An author obtains the separately owned point and one of its bindings, then calls
`createPointContribution(point, binding, { id, payload, required? })`.
The default is required. The constructor derives `schemaVersion: 2`,
`extensionPoint`, `operation` and `contract`; callers do not duplicate these
coordinates. Host admission still validates untrusted JSON independently and
returns detached frozen snapshots. Author construction does not grant permission
or bind executable code.

Each old five-field row needs a semantic owner decision:

| Old field | New meaning |
| --- | --- |
| `id` | Preserve the contribution identity |
| `contract` | Data-contract `contract.id`, after owner confirmation |
| `revision` | Data-contract `contract.revision`; never infer the point revision |
| `required` | Preserve explicit necessity; optionality cannot hide malformed supported data |
| `payload` | Preserve data only when the exact owner validator still accepts its meaning |

The missing `extensionPoint` id/revision and `operation` cannot be recovered
from those five fields. For the maintained Quota example the owner mapping is
`scheduler/admission@1`, operation `add`, data `scheduler/quota@5`. Its deliberate
revision-6 rejecting control changes `contract.revision`, not the point.
The capacity receiver uses `scheduler/admission@1` / `add` /
`scheduler/capacity@1`. Heading and optional panel records require their own
explicit owner mapping. Never translate every legacy row into `add`.

Remove active uses from generators, source kits, browser entrypoints, cold
consumers and both public barrels together. Reject untagged five-field rows,
`schemaVersion: 1` and unknown versions before invoking payload validators.
Preserve historical old-reader tests only as labelled replay evidence; do not
ship that reader in the new archive.

## Release manifests and planner v3

A release offers points as:

```ts
pointOffers: [{ point, revision, operations, dataContract, dataRevision }]
```

A consumer version requires points as:

```ts
pointRequirements: [{
  contributionId,
  owner: { kind: 'plugin', publisher, id }, // or { kind: 'host' }
  point, revision, operation, dataContract, dataRevision, optional
}]
```

Derive `contributionId` from the shipped declaration's local `id`; it must be
unique within its release. Compare all declaration and requirement rows by that
ID, including omitted optional declarations, and reject missing, extra or
inconsistent rows. A required plugin owner has exactly one matching `requires`
entry with an explicit version range; never invent a wildcard range. Conflicting
owners for the same point/revision within one consumer refuse even when an owner
is absent and optional.

Use actual owner coordinates and exact supported revisions. A Host point
inventory row is `{ id, revision, operations, dataContract, dataRevision }`.
Publisher identity belongs to the plugin requirement, not merely its display
name. Legacy `extensions` rows reject with `invalid-release-manifest`: prove
whether their old interpretation was a fixed Host point and prove the exact
data binding, or issue a newly packaged plugin-owner declaration. Do not rename
fields blindly or mutate a signed manifest.

Pass policy `extension.artifact-planning/v3` and adapter
`extension-artifact-planner-v3`. Requirements are conditional on the selected
consumer version and are solved with release dependencies in the existing
solver. An incompatible newest version can therefore yield a compatible lower
version. An unselected consumer must not constrain the result.

A required incompatibility is `unsatisfiable`. Optional requirements do not
install a provider or change its selected version to obtain compatibility.
Their omission reasons are `owner-absent`, `point-absent` and `binding-absent`.
When the selected owner supports the requested operation but lacks the requested
data-contract ID or revision, retain an explicit `binding-absent` omission.
A forbidden operation still refuses the whole candidate, including optional
contributions. A contract ID offered only under another operation is forbidden;
an unsupported revision under the requested operation remains `binding-absent`,
even if another operation offers the requested revision. Publisher ambiguity and
substitution refuse separately; optionality never authorizes another owner.
Existing peer binding and Host routing rules remain explicit.

Canonical results and prior plans carry `pointBindings` rows containing
`consumer`, the complete `requirement` including `contributionId`, optional
`provider`, and `status: 'bound' | 'absent'`. Absent rows require one of the three
omission reasons; bound rows forbid `reason`. A selected plugin provider remains
in the row even when its point or data binding is absent. Every Host row retains
`hostRevision`, including omissions. Keep the exact result rather than rebuilding
these closed records by hand. A changed Host snapshot with an unchanged
`expectedRevision` refuses as stale; a deliberately refreshed plan records the
new revision and needs fresh Host confirmation.

V1/v2 input and prior policies refuse with `unsupported-policy`. Obtain fresh
verified candidates and Host facts, re-evaluate, and inspect the complete delta.
A changed owner route, contribution tuple or bound/absent status requires
`changes.rebind` for that consumer. Exact artifact version/digest replacement
uses `changes.replace`; an unchanged route does not also require rebind. Refreshing
only the Host revision likewise does not invent a replacement or route change.
Publisher identity cannot be replaced under an existing installation. Consent
and activation still bind the complete refreshed plan; replacing a policy string
alone is invalid migration.

## Explicit Wasm capture profile and asset access

`createWasmArtifactVerifier` accepts exported
`WasmArtifactOptions extends NodeArtifactOptions`, with optional
`captureProfile: 'wasm-module-v1' | 'wasm-module-assets-v1'`. Omitting it keeps
the default exactly-one-module closure. Opt into `wasm-module-assets-v1` only
when the verified artifact includes inert assets beside its one module.
Unknown profiles refuse with `artifact.input` before I/O. Both retain the same
target, media and 65,536-byte module limit; the opt-in profile reuses existing
16-file, 8 MiB total and 4 MiB per-asset limits and media/executable-suffix
refusals. It never admits a second module.

Facts retain `executableProfile: 'wasm-module-v1'` and add `captureProfile` to
identify the capture closure separately from execution ABI. Update typed facts,
independently implemented handles and TEST doubles when upgrading.
`VerifiedWasmArtifact` now requires
`readonly readAsset: (path: string) => Uint8Array`. Call it to obtain a detached
copy of already verified inert metadata. As with the existing Node artifact
method, an unknown asset refuses with `artifact.input`; it cannot request module
bytes, refetch content or reopen staging paths. Staging cleanup finishes before
the handle returns; no new `close` API is required. Continue to obtain module
bytes through `copyModule` and validate the exact ABI in the consuming executor.

ADR-0021 supersedes only ADR-0019's one-layer closure clause for this explicit
opt-in. The default capture profile, finite native sum ABI and execution policy
remain unchanged. This establishes no broader isolation or production profile.
Node artifact receives a minor 0.x changeset because its public API and archive
change; unchanged packages do not receive speculative bumps.

## Rollout, checks and recovery

Record exact candidate source and archive hashes and compare the prior modern
author bytes against the new receiver without recompilation. Check the new
modern data against the compatible old reader. Verify removed ESM/type exports,
closed deep imports, NodeNext/Bundler author builds, whole-batch refusal and
useful behavior in independent installed consumers. Planner checks include
publisher substitution, mixed offer revisions, version-conditional requirements,
optional absence versus incompatibility and stale prior-plan refusal. These are
required checks, not assertions that this document executed them.

Keep a real legacy installation on a supported prior Host, or disabled with a
clear reason, until the owner issues an explicitly migrated and newly signed
release. Never rewrite its archive in place. Preserve the old exact package and
plan evidence for rollback. Returning to the old Host uses its compatible
policy and fresh authority checks; entering the new Host requires v3
re-evaluation. A retired generation is not reactivated: previously verified code
returns through a new generation with current authorization and cleanup rules.

The assigned end-to-end target is a TEST Host with emulated identities and data.
Use real GM/EF/LMU and the selected isolation mechanism for every claimed
boundary. Emulated data does not prove or replace isolation. Unsupported runtime,
build isolation and production security profiles stay explicit limitations;
this migration neither requires real product adoption nor admits a stable SPI.

## Shared operation vocabulary

The planner now depends on Core's public `isContributionOperation` guard and
uses `ContributionOperation` for offer, requirement and Host operation types.
Keep `add`, `observe`, `decorate` and `replace` as the shared closed vocabulary;
an owner still decides which of them a particular point supports. Unknown
release operations refuse as `invalid-release-manifest`, and malformed or
unknown Host operations refuse as `invalid-point-operations` before solving.
Use the corresponding minor Core/planner releases together. Disposable packed
qualification must provide their exact matching archives, including Core as an
explicit local dependency; it must not fall back to the older published Core.
This dependency and type change preserves schema-2 contribution bytes, policy
v3 identities, the existing solver and immutable ADR records.
