---
id: ADR-0032
type: adr
status: proposed
owner: architecture
summary: Adds typed data-only advisory collection to the shared plugin Host.
related:
  - ADR-0024
  - ADR-0030
---

# ADR-0032: Data-only advisory collection

## Context

ADR-0024 closes the author route and action vocabulary. An application needs
independent, non-blocking advisory findings from its built-in reviewer and
admitted plugins. Checks can veto, and replacement selects one implementation;
neither represents that contract. The owner approved a typed collection point.

## Decision

This decision supersedes the closed author-route and action-vocabulary portions
of ADR-0024 when accepted; its other decisions remain unchanged. `defineCollect`
declares the input and one finding schema. Each plugin contribution uses
`collect` and returns either one finding or `null`. The generated manifest
records the collection explicitly, so older readers refuse the new action.
The owner controls the permitted input, finding schema and order. The Host
attaches each contribution's actual identity and independently reports empty,
invalid, denied, failed, timed-out and unavailable results. Results contain
plain data only; they cannot veto a save or convey state mutations, commands
or UI.

The Host captures admitted generations before asynchronous work, checks each
recipient before disclosure and again before returning a finding, and keeps
execution under the existing Live Module Updates owner through settlement.
Revoking an owner fences the whole collection; revoking a contributor removes
only that contributor's stale result. A slow or failed contributor cannot
remove a valid sibling. The Host uses its existing Get Modular Effect adapter
for scoped invocation and interruption; no second owner or registry is added.
The root Host call is the only supported collection entry in this candidate;
nested and view calls fail closed until their publication boundaries receive
and test the same authority sweep. An application must supply the optional
monotonic `Rights.revision` for collection; policy and revision change as one
owner transaction. Without it, collection recipients are denied. Grant guards
also invalidate during revocation and unresolved writes. Grant invalidation is
scoped to the plugin installation: a change can invalidate multiple findings of
the same plugin but cannot invalidate a distinct plugin's findings. Product
rights revisions are area-scoped, so a policy change conservatively invalidates
all findings in that area. An opaque proof is bound to the captured installation,
contribution, subject and root; the Grants owner advances it only for its exact
successful once reservation. It travels only through Host-private invocation and
nested call ports, never through plugin input or context. Other writes, an
unknown result or a revoked grant fence the proof. The application runs
its own built-in reviewer; the Host collects its data-only answer in the same
owner-declared order as admitted plugin answers, without a plugin installation
for the built-in. The application registers the immutable point for the Host
lifetime through the native composition input. Editor scopes cancel their own
requests and suppress stale draft results; they never wait for collection to
save. The author archive carries the target descriptor fingerprint in its
existing `needs` metadata. Admission and plan refresh compare it against the
same area-bound application declaration before delivering input. Archives that
lack that exact evidence require repacking; a new reader refuses an unmatched
target. No production consumer is admitted by this decision.

## Consequences

- Core, Kit, the manifest reader and Host dispatch change together. Old readers
  must fail closed; consumers upgrade the compatible set deliberately.
- The generic Host keeps no application-specific finding or presentation model.
- TEST qualification must cover installed archives, cancellation, rights,
  independent contributor revocation and actual settlement; a mock cannot
  establish those properties.

## Rejected alternatives

- `check`: a failure or refusal blocks an operation and loses independent advice.
- `replace`: chooses one contribution and does not retain built-in advice.
- A separate application registry: duplicates Host admission and lifetime policy.
