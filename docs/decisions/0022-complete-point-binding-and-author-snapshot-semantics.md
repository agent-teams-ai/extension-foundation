---
id: ADR-0022
type: adr
status: accepted
owner: architecture
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-20
summary: Refines contribution identity, owner constraints, optional omissions and immutable author snapshots under the assigned TEST acceptance.
related:
  - ADR-0021
  - ADR-0020
---

# ADR-0022: Complete point binding and author snapshot semantics

## Context

The owner supplied the December 20 supplementary acceptance and delivery cards
for the existing PLAN/CORE/JOIN and TEST journey. Their P1–P8 and author-input
criteria expose missing identity, omission and snapshot facts in the first
implementation. The implementing agent records this bounded successor under
the existing owner assignment after review of the final Core/planner APIs and
the focused rejecting checks. Exact API approvals bind the final declarations. Type names are implementation
choices; the semantics below are the assigned result.

The accepted bytes of ADR-0021 remain unchanged. This decision replaces only:

- "Single Core route": author construction's input and returned snapshot
  guarantees, retaining its arguments, default necessity and schema-2 carrier.
- "Release-bound planner policy": incomplete requirement/binding identity,
  present-data omission rule, provider facts and authorization of rebinding.
- "Ownership and release control": the applicable exact approval decision for
  these further Core/planner public changes; ADR-0020's release process remains.

ADR-0021's verified Wasm capture profiles and asset access remain unchanged.
No package ownership is transferred and no full-ADR supersession is declared.

## Decision

### Independent inert author snapshot

Keep `createPointContribution(point, binding, { id, payload, required? })`,
with `required` defaulting to `true`. Return
`SelectedPointContribution<Payload>` intersected with exact readonly point,
data-contract and operation coordinates inferred from the chosen binding.
Its entire schema-2 carrier, coordinates and payload are detached and deeply
frozen using the existing inert-metadata snapshot mechanism. Mutating the
input or its nested payload cannot change the returned declaration.

Accept only the author keys `id`, `payload` and optional `required`. Reject
unknown/reserved fields even through a variable or non-TypeScript caller;
inspect descriptors before reading values so accessors never execute. Invalid
identity, necessity, payload or inert-data bounds throw
`Error('contribution.invalid-input')`. A non-member owner binding remains
`Error('contribution.invalid-binding')`. Constructing metadata neither invokes
an owner payload validator nor grants execution. The receiving Core continues
its independent full-candidate validation.

### Complete release declarations and owner constraints

Add mandatory `contributionId: string` to each `PointRequirement`, unique within
one release. Different releases may reuse a local contribution ID. The packager
derives the requirement and shipped declaration from one binding; JOIN compares
all signed declarations by contribution ID, exact point/data revisions,
operation, owner and necessity. Missing, extra or duplicate rows refuse before
execution. Each consumer gets only its own effective trusted points. Conflicting
owners for the same point id/revision within a consumer refuse even when one
owner is absent and optional; Core's coordinate lookup cannot infer ownership.

A required plugin-owner link needs exactly one explicit matching `requires`
ID/range. Intersect that range, target, publisher and every required binding
inside the selected consumer version's existing solver dependencies. A packager
may derive a verified range from its author contract, but cannot synthesize `*`
when the range is unknown. An explicitly supplied range remains subject to the
existing range validation. Optional links create no installation dependency and
inspect only the selected set. Keep explicit peer routing and the single-target
profile; no second solver, alias resolver or mixed-target admission is added.

One plugin ID has one publisher throughout the finite candidate universe.
Reject ambiguity before selection, including different versions belonging to
different publishers. A prior installation cannot switch that publisher even
with `changes.replace`; publisher substitution is not an update of the same
installation.

### Optional decisions and exact provider facts

Each `PointBinding` keeps `consumer`, `requirement`, optional exact plugin
`provider` and optional `hostRevision`, with this result union:

```ts
{ status: 'bound'; reason?: never }
| { status: 'absent'; reason: 'owner-absent' | 'point-absent' | 'binding-absent' }
```

Retain the selected plugin provider's exact lock entry even when its point or
data binding is absent. Host-owned rows carry the actual `input.hostRevision`
and no plugin provider. `expectedRevision === hostRevision` still guards input
freshness. Canonical and prior representations retain the same checked facts;
prior validation links consumer/provider entries and, when available, compares
them with their exact captured manifests. Never invent facts in an old policy.

A required missing owner, point or binding cannot produce a plan with that
consumer. Optional missing owner yields `owner-absent`; absent exact point
revision yields `point-absent`. If the operation is supported at that point but
the requested data-contract ID/revision is absent, yield `binding-absent`.
An unsupported operation, or a data contract known only for another operation,
is a refusal. Invalid known payloads, malformed metadata, duplicate identity,
false ownership or inconsistent signed bytes also refuse the entire candidate;
optional does not suppress those errors. Exact Core codes retain their own
meaning and are not renamed into planner omission codes.

### Replacement versus explicit route change

A route identity includes consumer namespace/ID, contribution ID, owner identity,
point/revision, operation, data-contract/revision, necessity and bound/absent
status. Compare this route when deciding `changes.rebind`. A changed exact
artifact version/digest is governed by `changes.replace`, without requiring a
duplicate rebind for an unchanged route. A changed Host revision likewise
requires fresh validated inputs, not a fictitious byte replacement or route
change. A deliberately rebuilt plan carries the new Host revision.

Moving from absent to bound changes the route and needs explicit rebind
permission and renewed Host confirmation. Stable local contribution IDs make
this delta reproducible independently of discovery order. Persist omission
reasons and full identities canonically; sorting uses the existing deterministic
serialization, not process traversal order.

### Delivery and evidence

These are refinements within the unreleased Core/planner migration. Keep the
coordinated minor changesets, guide, rejecting tests, signed packaged consumers
and exact Foundation API approvals in the same delivery. Do not alter released
baselines or accepted ADR-0021 to conceal the changed semantics. Approval
fingerprints are computed only after declarations and policy are agreed.

The reusable mechanisms stay in their existing Core/planner owners; product
consent, orchestration, state, UI and physical recovery stay in the TEST Host
and established GM/LMU/RUN owners. Approximate additional implementation is
30–80 Core and 100–200 planner LOC plus focused tests, reusing inert snapshots
and the current solver. The cost is a larger checked carrier and coordinated
consumer upgrade; it avoids a consumer-local identity/compatibility engine.
No stable SPI, production adoption or broader isolation guarantee is admitted.

## Consequences

- Authors receive independent immutable metadata and predictable input errors.
- Every signed contribution has one explainable selection or omission.
- Byte updates and route changes receive their distinct existing permissions.
- Qualification binds the final bytes and exact reasons to P1–P8 and the TEST
  journey. This decision and source presence are not executed qualification.

## Rejected alternatives

- Ignore unexpected input: reserved-field misuse would appear accepted.
- Share mutable author payloads: packaged metadata could change after capture.
- Infer missing owner ranges or merge same-name publishers: ownership and
  compatibility would depend on hidden policy.
- Treat all present data mismatch as failure: it contradicts the assigned
  supported-operation optional omission criterion.
- Require rebind for every byte replacement: it conflates route choice with
  ordinary version authorization and obscures the meaningful delta.
