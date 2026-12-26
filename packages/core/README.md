# Extension Foundation Core

`@extension-foundation/core` selects compatible extension contributions against
contracts owned by the consuming application or library. It is a small ordinary
TypeScript/JavaScript library: no Get Modular dependency, Node API, registry,
credentials or Host is required.

This is a provisional `0.x` package under
[ADR-0016](../../docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md),
published to npm under
[ADR-0020](../../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md).
Install it with an exact version saved:
`npm install --save-exact @extension-foundation/core`. A minor release may
break the API and ships a migration guide in `CHANGELOG.md`; the
[package releases guide](../../docs/architecture/package-releases.md) covers
updates and the verified compatible set. A stable public extension SPI is a
separate stage.

## Migrating view places and menu actions

The next minor version makes `menuAction` an action-only kind. Supply `run`
with an operation instead of `view`; `input` maps the place fields to the
operation fields. Each supplied field must fit the operation. Required fields
not supplied by the place remain available for the person's form. An action
cannot be passed to `defineItem`. Rebuild generated contract packages after
this change; their menu points now have the `ActionPlace` type.

A place that displays content keeps a view kind. The chain fixture's
`bob/history/entry-panels` displays a mounted risk panel and therefore changes
from `menuAction` to `panel`. Its ID, input, contribution and view stay the
same. Rebuild generated contract packages and manifests. In this chain the
independent history manifest changes only that kind; rules has no capability
need for the place, so its manifest remains unchanged. Previous immutable
archives keep their original bytes. Page, settings section,
widget and panel kinds are now named exports.

`defineReadableState` also requires `initial`, typed by the declared value
schema. Kit copies that one public author default from the verified manifest
into the generated contract. The descriptor copies and deeply freezes it.
This is definition metadata, never a stored value or personal information;
a foreign state's first read uses it until an authorized value arrives.

`core/run` supplies `createViewContext` for cooperative pages. Read-only state
handles stay stable for equal state IDs and canonical keys. Closing a view
cancels its calls and detaches its watches while preserving the last read.
The Host still rechecks the current source and rights at use. The required
`from.reference` in prepared text is ephemeral, tied to one authenticated
connection and attachment. Descriptive plugin, version and contribution fields
must match that binding. Never retain this reference in manifests, settings,
durable data or diagnostic logs. Reconnect obtains a fresh source; it queries
an accepted operation's status rather than replaying a lost mutation.

## When to use it

Use the core after your Host has obtained bounded inert contribution metadata
and selected its own known contracts. The result tells the Host which declared
contributions it understands and which unsupported optional contributions it
omitted. A rejected candidate exposes no selected prefix.

The core does not load candidate code, verify artifact signatures, grant
permissions, install an extension or coordinate a live update. Those facts have
different owners. See the [delivery responsibilities](../../docs/architecture/plugin-delivery-plan.md)
and [system map](../../docs/architecture/live-extension-system-map.md) for their
integration boundaries.

### Reading a plugin package

Host adapters and author tools share `packageLimits`, `createPackageEntryGate`
and `checkPackageContents` from the public root. These APIs have no Node or tar
dependency and do not evaluate plugin code.

Create one entry gate per archive. Feed every decoded `PackageEntryHeader`
before collecting a body or inserting a file into a map. The gate accepts
portable files and directories under `package/`, including empty files and
an explicit root directory. It rejects duplicate or case-equivalent names,
file/directory conflicts, unsupported kinds, unsafe paths, malformed sizes
and exceeded entry or byte bounds. `undefined` means that header passed;
a `PackageStructureCode` is terminal for the entire archive, including
later calls to that gate.

After all headers pass, call `checkPackageContents(files, sha256)` with the
complete file map keyed by paths below `package/`. The trusted hash adapter
returns lowercase SHA-256 hex for bytes or UTF-8 text. The result contains
either `contents` (`PackageContents`: digest, manifest and declared payload
files) or `refusal` (code and optional manifest problems). The check requires
canonical manifest bytes, exact listed sizes and digests, no undeclared
payload, and inert `package.json` metadata naming that plugin and version.

The reader still owns packed-byte and decompression bounds, framing,
stream termination and IO. Discard the whole candidate on any refusal;
building a map first loses evidence of duplicate headers. Structural success
does not establish source trust, signature validity or permission to install
or execute. Those decisions remain with the Host.

## Installation

Install a released version from npm:

```sh
npm install --save-exact @extension-foundation/core
```

To try unreleased source, create a distributable with the declared build tooling
and install that `.tgz` with your own package manager:

```sh
pnpm --dir packages/core pack --pack-destination /absolute/path/to/artifacts
npm install /absolute/path/to/artifacts/extension-foundation-core-<version>.tgz
```

Import only `@extension-foundation/core`. The package's export map closes deep
paths, and consumers use emitted `.js` and `.d.ts` files instead of repository
TypeScript source.

## An owner-defined contract

The owner defines the contract identity, exact revision and synchronous payload
predicate. The predicate is trusted Host code; it never comes from artifact
metadata.

`OwnerContract.validate` declares `this: void`. Matching invokes the
captured predicate as an ordinary function, with no caller-supplied receiver.
Use a plain function or a closure. For an instance method, bind it explicitly
when constructing the owner contract, for example
`validate: rule.validate.bind(rule)`. Do not depend on the library supplying
the original owner object as `this`.

The library captures the callback reference, not arbitrary state held by a
closure or bound instance. Capture immutable settings in your own predicate
when those settings must remain fixed. The strict type checks reject an
explicit incompatible receiver requirement; inferred object methods may still
typecheck, so the documented calling convention also matters at runtime.

## Compatibility and failure semantics

### Identities and revision policy

The owner assigns stable logical identities and states the meaning of each exact
revision. Identifiers start with a lowercase ASCII letter, followed by lowercase
letters or digits; further nonempty letter/digit segments may be separated by
`.`, `_`, `/` or `-`. Point and contract identifiers require at least one such
separator. Contribution identifiers may have one segment. All identifiers are
limited to 128 UTF-16 units and are compared exactly, without normalization.
This grammar establishes neither publisher ownership nor authority to execute.

A revision is a positive safe integer. The carrier's `schemaVersion: 2`, the
point revision and the payload-contract revision are separate values. A package
version describes a library release; an artifact digest identifies bytes;
installation and generation identities belong to their respective owners.
Changing any one of these values does not negotiate the others.

There is no implicit conversion from earlier carriers or semantic-version range.

### Exact point and operation contracts

Use `matchPointContributions` when a contribution names an extension point and
one of `add`, `observe`, `decorate` or `replace`. An owner lists explicit
operation/contract id/revision bindings at each exact point id/revision. It does
not separately list operations and contracts: that would accidentally admit
every combination. Distinct exact revisions of the same point or payload
contract may coexist. Each point id/revision appears once, and each complete
operation/contract id/revision binding appears once within that point revision.
Support at one point revision or operation does not carry over to another.

```ts
import {
  matchPointContributions,
  type OwnerExtensionPoint,
} from "@extension-foundation/core";

interface SummaryOptions { readonly style: "compact" }

const summary: OwnerExtensionPoint<SummaryOptions> = {
  id: "manifest/summary",
  revision: 1,
  contracts: [{
    operation: "replace",
    id: "manifest/summary-options",
    revision: 1,
    validate(value): value is SummaryOptions {
      return typeof value === "object" && value !== null &&
        Object.keys(value).length === 1 &&
        "style" in value && value.style === "compact";
    },
  }],
};

const decision = matchPointContributions([{
  schemaVersion: 2,
  id: "compact-summary",
  extensionPoint: { id: "manifest/summary", revision: 1 },
  contract: { id: "manifest/summary-options", revision: 1 },
  operation: "replace",
  required: true,
  payload: { style: "compact" },
}], [summary]);
// decision.ok === true; the immutable metadata is compatible with this owner.
```

This checks metadata compatibility. The point owner still selects and authorizes
executable implementations; LMU and the Host retain invocation, ordering,
observation delivery and lifetime. A compatible `replace` declaration does not
authorize replacing the current provider.

| Point-carrier condition | Result |
| --- | --- |
| Exact point, operation and payload-contract tuple | Validate its payload, then select in declaration order |
| Unknown required point / unsupported required point revision | Whole candidate refuses with `unknown-required-point` / `unsupported-required-point-revision` |
| Unknown optional point / unsupported optional point revision | Explicit `unknown-point` / `unsupported-point-revision` omission |
| Known point revision does not support the operation | `unsupported-point-operation`, including optional declarations |
| Within the selected point revision, payload contract is known only under another operation | `unsupported-operation-contract`, including optional declarations |
| Unknown payload contract / unsupported payload revision | The required rejection or optional omission in the table below |
| Invalid owner table, accessor or duplicate complete point/binding identity | `invalid-owner-points` |

The complete carrier shape and all tuples are checked before the first payload
predicate. A malformed or incompatible later entry therefore cannot trigger an
earlier predicate. Invalid known payloads still reject the whole candidate;
predicates must remain effect-free because an earlier payload predicate may
already have run. Required/optional status never hides a malformed supported
payload or a known operation/contract mismatch.

The point carrier has exactly `schemaVersion`, `id`, `extensionPoint`,
`contract`, `operation`, `required` and `payload`; each reference has exactly
`id` and `revision`. The shared snapshot budgets below apply once to the whole
carrier. At most 64 explicit point-revision records and 64 total
operation/contract/revision bindings across all those records are allowed.
The [installed point consumer](../../tests/fixtures/packaged-core/point-consumer.ts)
compiles all four operations against the packed public root and checks
whole-candidate refusal before owner predicates.

### Typed selection without a project-wide payload union

Declare owner points with `as const satisfies OwnerExtensionPoint<Payload>`
when their exact binding identities are known. Match the entire carrier once
using the actual owner descriptors; then select the rows for a specific point
and operation contract:

```ts
import {
  createPointContribution,
  contributionsForBinding,
  matchPointContributions,
  type OwnerExtensionPoint,
} from "@extension-foundation/core";

interface Heading { readonly text: string }
const heading = {
  id: "document/heading", revision: 1,
  contracts: [{
    operation: "add", id: "document/heading-options", revision: 1,
    validate(value: unknown): value is Heading {
      return typeof value === "object" && value !== null &&
        "text" in value && typeof value.text === "string";
    },
  }],
} as const satisfies OwnerExtensionPoint<Heading>;

// raw is decoded metadata; additional points may come from independent owners.
function headings(raw: unknown) {
  const admitted = matchPointContributions(raw, [heading]);
  if (!admitted.ok) throw new Error(admitted.reason);
  return contributionsForBinding(admitted.selected, heading, heading.contracts[0])
    .map(entry => entry.payload.text);
}
```

The projection compares all five binding coordinates, preserves source order
and returns a frozen list of the original admitted rows. It does not rerun
predicates, perform another admission, choose executable providers or grant an
effect. A missing binding yields an empty list. The operation's owner still
decides required cardinality and useful behavior. Widening a descriptor or
erasing a selected list to unknown removes type precision; a later string lookup
cannot recreate it. The explicit payload generic remains supported. The installed point and revision consumers exercise both
independent owners and different revisions/operations of a single point.

### Authoring against an exact owner binding

Contract owners publish named constructors that call the shared builder. Authors
supply only the local id and payload, with optional `required: false` in profiles
that support omissions throughout installation and admission:

```ts
import { createPointContribution } from "@extension-foundation/core";

const addHeading = (input: { readonly id: string; readonly payload: Heading }) =>
  createPointContribution(heading, heading.contracts[0], input);
const contribution = addHeading({ id: "title", payload: { text: "Review queue" } });
```

`PointContributionFor` also describes the exact serialized carrier. The authored
input payload may be mutable. Construction captures a detached readonly snapshot;
the matcher separately validates actual bytes at runtime. Broad descriptors lose exact
type guarantees. Author construction grants no installation or execution rights.

### Adding an explicitly supported revision

Continue the summary example above. Before the change, the Host accepts only
point revision 1 with payload revision 1:

```ts
const before: readonly OwnerExtensionPoint<SummaryOptions>[] = [summary];
```

The new payload adds a required item limit. Give it its own exact validator and
explicitly list every supported combination in the new Host configuration:

```ts
import type { OperationContract } from "@extension-foundation/core";

interface SummaryOptionsV2 {
  readonly style: "compact";
  readonly maxItems: number;
}

const limitedSummary: OperationContract<SummaryOptionsV2> = {
  operation: "replace",
  id: "manifest/summary-options",
  revision: 2,
  validate(value): value is SummaryOptionsV2 {
    return typeof value === "object" && value !== null &&
      Object.keys(value).sort().join(",") === "maxItems,style" &&
      "style" in value && value.style === "compact" &&
      "maxItems" in value && typeof value.maxItems === "number" &&
      Number.isSafeInteger(value.maxItems) && value.maxItems > 0 &&
      value.maxItems <= 64;
  },
};

type SummaryPayload = SummaryOptions | SummaryOptionsV2;
const after: readonly OwnerExtensionPoint<SummaryPayload>[] = [
  { ...summary, contracts: [...summary.contracts, limitedSummary] },
  { ...summary, revision: 2, contracts: [limitedSummary] },
];
```

Point revision 1 now accepts both payload revisions; point revision 2 accepts
only payload revision 2. Old payloads remain unchanged and use their original
validator. Adding revision 2 does not supply `maxItems` to revision 1 or make a
revision-1 payload valid as revision 2. The owner separately implements and
qualifies behavior for each accepted shape. In this example, removing payload
revision 1 while keeping revision 2 makes required revision-1 declarations
refuse and optional ones appear in `omitted`.

The [installed revision consumer](../../tests/fixtures/packaged-core/revision-consumer.ts)
executes old and new payload shapes before and after an owner configuration
change. It also checks an unlisted required point or payload revision later in a
batch: no earlier predicate runs and no selected prefix escapes. Distinct consumers
qualify the library's metadata contract; independent implementations of a
runtime contract require their own shared conformance cases.

### Common payload contract outcomes

| Input or owner condition | Result |
| --- | --- |
| Known contract, exact revision, valid payload | Selected in declaration order |
| Unknown required contract | Whole candidate refuses with `unknown-required-contract` |
| Required revision differs | Whole candidate refuses with `unsupported-required-revision` |
| Unknown optional contract | Explicit `unknown-contract` omission; no owner validator call |
| Unsupported optional revision | Explicit `unsupported-revision` omission; no owner validator call |
| Invalid payload for a supported contract, including optional | Whole candidate refuses with `invalid-contribution-payload` |
| Throwing or non-boolean owner predicate | Whole candidate refuses with `invalid-owner-validator` |
| Malformed envelope or non-inert metadata | Whole candidate refuses with `invalid-contribution-carrier` |
| Duplicate contribution identity | Whole candidate refuses with `duplicate-contribution-identity` |
| Invalid owner definition or duplicate exact point/binding | Whole candidate refuses with `invalid-owner-points` |

No cross-revision compatibility is inferred. A future compatibility relation
requires owner-authored behavior and its own evidence. Treat the exported
failure reasons as typed metadata outcomes for the selected package artifact;
they are separate from invocation failures and are not instructions to retry.

A successful result contains `selected` and `omitted`. A failure contains `ok: false` and `reason`, and contains
`contribution` when a single already-decoded entry caused the refusal. This
frozen attribution carries only `id`, `extensionPoint`, `contract` and
`operation`. Invalid owner tables, malformed carriers and duplicate identities
have no single-entry attribution. Payloads and validator exceptions are never
included. The owner table is captured before validation, and the
entire carrier is copied and recursively frozen before any owner predicate runs.
Mutating the original input afterwards cannot change the selected snapshot.
Selected payload types are recursively readonly, including arrays and tuples,
without changing the author-owned input DTO. An author who needs an editable
copy must construct one explicitly; a mutable predicate type does not make the
accepted snapshot writable.
Owner predicates may already have run when a later contribution rejects, so
predicates should validate data rather than perform application effects.

Payload types are supplied by the owner. When matching several distinct payload
schemas, use their union and narrow it explicitly before use. An arbitrary
string contract identity does not itself narrow a TypeScript union. The
[type fixtures](../../tests/fixtures/packaged-core/types.ts) demonstrate these
compile-time boundaries.

The current artifact deliberately replaces the earlier unspecified
validator receiver with this receiver-free contract. Existing functions and
closures continue to work; migrate receiver-dependent methods with explicit
binding or a closure before selecting this artifact. This changes the owner
callback API, not the serialized carrier, point or payload revision. Obtain the
complete qualified artifact instead of treating all earlier private `0.0.0`
archives as interchangeable.

### Runtime semantics belong to the point owner

The operation tag selects a metadata binding. The point's separate runtime
contract must define its useful behavior, typed result and domain failures.
The [operation design](../../docs/architecture/extension-operations-and-dependency-resolution.md#2-the-four-operations)
assigns the relevant obligations:

| Operation | Owner-defined execution policy |
| --- | --- |
| `add` | Contribution cardinality, explicit order, conflicts and invocation |
| `observe` | Read-only bounded delivery; an observer cannot veto, retry or change the foreground result |
| `decorate` | An explicit same-generation chain, its `next` continuation and permitted transformations or short circuits |
| `replace` | One explicitly selected provider, current authority and the LMU generation switch; no implicit fallback after failure |

Configuration supplies inert preparation data. Disable and remove are lifecycle
actions. None adds a fifth contribution operation. Retained and new generations
access canonical state through its actual owner; accepting metadata does not
migrate state or establish compatibility for old in-flight work.

Keep the [invocation and cancellation outcomes](../../docs/architecture/extension-operations-and-dependency-resolution.md#errors-and-cancellation)
with their owners: LMU reports invocation return, failure or refusal; a
capability reports its business effect; the native owner reports cleanup and
physical termination. Requesting cancellation, closing fresh admission and
settling an invocation are separate facts. The core supplies no cancellation
or execution policy.

## Inert metadata and limits

Pass decoded current-realm JSON-like data: plain objects, arrays, null, booleans,
finite numbers and strings. Null-prototype records are also accepted. Functions,
accessors, class instances, sparse arrays, symbol or hidden properties, cycles
and non-finite numbers refuse. The envelope fields are exactly `schemaVersion`, `id`, `extensionPoint`,
`contract`, `operation`, `required` and `payload`.

The Host must bound decoding before calling the library and must not pass
candidate-created JavaScript objects. Proxy reflection traps can execute code;
this API is not a hostile-object sandbox. Getters and `toJSON` hooks on ordinary
metadata are not invoked. Only the separately supplied trusted predicates run.

| Bound | Maximum |
| --- | ---: |
| Contributions per nonempty carrier | 64 |
| Owner contracts | 64 |
| Visited values across the complete carrier | 2,048 |
| Nesting depth, including the carrier | 16 |
| Combined text in values and property names, in UTF-16 units | 65,536 |
| Contribution, point or contract identity, in UTF-16 units | 128 |

These fixed values are exported as frozen `contributionLimits`. The exported
`PointCompatibilityFailure`, `PointCompatibilityResult`, `OwnerContract`,
`SelectedPointContribution` and `OmittedPointContribution` types describe the public root
surface. Internal metadata helpers are not public API.

## Next boundary

Treat the result as compatibility data. Before executing a selected extension,
the Host still verifies its artifact and executable profile, chooses its known
loader/export contract, checks current authority, and owns effects and resource
lifetime. Optional omission is visible data for the caller; it is never a grant
or an implicit fallback after an authority failure.

For the independent author-to-update route, follow
[R1 in the current execution programme](../../docs/architecture/plugin-delivery-plan.md#remaining-execution-programme-2026-12-12)
and its [composed review consumer](../../fixtures/composed-review-consumer/index.ts).
That TEST Host joins separately authored review implementations with actual Get
Modular assembly, native Effect scopes and the LMU update operation through
installed public contracts. The plan owns its current qualification status;
source availability alone is not a passed lifecycle or public-SPI gate. These
composition dependencies remain outside the core package.

See the [Feature Module Standard profile](../../docs/architecture/feature-module-standard-profile.md)
for the package's source boundaries and [agent navigation](../../AGENTS.md) for
the authoritative architecture and implementation entrypoints.

### Constructing author metadata

Receivers can use `snapshotMetadata(value: unknown)` to detach and recursively
freeze decoded plain data before applying their own schemas and field rules.
Its `MetadataValue` and `MetadataRecord` types describe the result. It preserves
absent fields and accepts JSON primitives, dense arrays and ordinary or null-prototype
records. Accessors, hidden or symbol properties, custom prototypes, cycles,
non-finite numbers and non-JSON values throw an error without invoking getters
or `toJSON`. The existing `contributionLimits` node, depth and text budgets apply;
callers must not depend on error message text. Bound decoding before this call.
Candidate-created Proxy objects remain outside this contract because reflective
Proxy traps execute code. This copier grants no authority and owns no product policy.

Use `createPointContribution(point, binding, { id, payload, required? })` in the
contract owner's named author constructors. The binding must be an exact member
of the point's contracts. Payload types come from that binding; coordinates and
`schemaVersion: 2` come from the owner descriptors. `required` defaults to `true`.
The constructor rejects an unlisted binding with `contribution.invalid-binding`.
Unknown or reserved input keys, accessors, malformed fields and non-inert or
oversized payloads fail with `contribution.invalid-input`. This also applies to
extra keys supplied through a variable or a JavaScript caller. Accessors are
never called. The complete result is detached and recursively frozen, with a
readonly payload type; later source mutation cannot change it. The existing
inert-metadata budgets include a single-entry carrier. Construction does not run
the owner's semantic payload predicate, grant authority or replace Host admission.

```ts
const declaration = createPointContribution(heading, heading.contracts[0], {
  id: "title", payload: { text: "Review queue" },
});
```

The public `isContributionOperation(value)` guard recognizes exactly `add`,
`observe`, `decorate`, and `replace`, and narrows to `ContributionOperation`.
Author construction, whole-batch admission and release planning share this
Core-owned vocabulary. Recognition alone grants no operation or execution right.
