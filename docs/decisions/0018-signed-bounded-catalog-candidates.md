---
id: ADR-0018
type: adr
status: accepted
owner: architecture
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-12
summary: Extends the private catalog profile with a signed finite candidate universe and source-bound dependency planning.
related:
  - ADR-0004
  - ADR-0005
  - ADR-0017
  - OD-002
---

# ADR-0018: Signed bounded catalog candidates

## Context

The owner assigned completion of the remaining private plugin foundation on
2026-12-12, with contracts and composition first, complete LMU use and no real
product integration. The implementing agent selects this bounded extension
under that assignment. This records an implementation decision; it does not
claim a separate owner vote for these exact schema fields or a public SPI.

ADR-0016 and ADR-0017 together admit five private package identities and a
schema-1 catalog with one
release per plugin. R2 requires authoritative multiversion input for the existing
WASM dependency planner. A Host-created candidate list with an asserted
`complete: true` cannot establish that the signed authority supplied the whole
finite input. This decision replaces only the schema-1/single-release clause of
ADR-0017. Its package ownership, strict TUF/expiry, private admission and public
publication constraints remain effective. Accepted ADR-0017 bytes stay unchanged.

## Decision

### One signed finite universe

The current reader accepts closed schema 2 only. A snapshot retains authority,
monotone catalog version, creation/expiry instants and releases, and adds one
`window` with `id`, `target`, `complete` and `plugins`. Each covered plugin query
has an `extensionId` and `namespacePath`. Coverage IDs are unique, with exactly
one namespace per ID; release rows belong to that coverage and namespace.
Multiple release versions are allowed, but a duplicate `(extensionId,
releaseVersion)` refuses. The catalog treats versions as opaque identities;
SemVer and preference ambiguity remain the planner's responsibility.

The existing 65,536-byte compact ASCII JSON limit remains. Coverage and release
rows each have a maximum of 128. A covered plugin may have no eligible releases.
The signed completeness assertion refers to this one finite target/window, not
all historical or future releases. An incomplete window is valid signed data,
but cannot become complete planner input. This selects no catalog service,
pagination protocol, global search or multiverse framework.

The Host snapshots its query and requested target before the first asynchronous
read. Route the anchor query once and read one selected authority once. Every
covered query, including empty sets, must route to that authority. Separately
require the exact anchor ID/namespace in coverage and the Host's requested target
in the window. Wrong authority, coverage or target refuses without fallback or
another source read. Exact single-release lookup requires an explicit version;
there is no implicit first/newest selection.

Active and deprecated candidates are eligible. Yanked, quarantined and revoked
rows produce explicit exclusions, not execution grants. Retain covered identities
when every version is excluded. Catalog facts, moderation and planner selection
remain distinct from current Host permission.

### Capture before planning

The consuming Host acquires every eligible immutable artifact through the
existing verifier and decodes each inert release manifest from that artifact's
own captured bytes. Compare the complete eligible descriptor set bijectively
with captures, including versions the solver will not select. Bind publisher,
repository, digest, target, plugin ID and version; bind installation scope to the
Host request rather than inventing a catalog scope field. Missing, extra,
duplicate or mismatched captures refuse before planning/evaluation. Never catch
an acquisition failure and continue with a smaller supposedly complete universe.

A portable structural matcher may compare data but cannot mint a verified
artifact capability or import the Node loader/planner. Only the existing
artifact verifier owns that capability. The Host supplies complete covered
candidate sets to the actual WASM solver. Existing planner outcomes remain:
missing demanded coverage is incomplete input; a demanded covered empty set or
complete incompatible dependency graph is unsatisfiable; manifest identity
mismatch is artifact metadata mismatch. Unrelated covered empty sets do not
invalidate an otherwise satisfiable selection. Capability denials are not a
moderation blacklist. Preserve the authenticated authority, snapshot content
digest and signed window ID, target, completeness and coverage in the candidate
projection. Planner snapshot/window/target/completeness are those exact facts,
not newly invented Host strings or an unconditional completeness flag.

### Migration and independent qualification

This is a breaking private schema change with one current reader, not permanent
dual-schema support. Retain the actually qualified schema-1 catalog and Node
catalog archives, with their source and SHA-256 provenance. A cold old consumer
reads a real signed schema-1 repository and writes its actual cache/checkpoint.
The new consumer preserves that trust state. Schema 2 at the same catalog
version refuses equivocation even when TUF metadata advances; schema 2 at the
next catalog version and properly advanced metadata succeeds. The old reader
rejects schema 2 and the new reader rejects schema 1. No checkpoint reset or
rebootstrap is a migration. Fixture publication of legacy bytes is not a
production writer API.

The signed installed diamond contains five actual releases: A2 depends on D2,
A1 on D1, B1 on D1, with both D versions available. Roots A and B must select
A1/B1/D1 through the real solver. Capture all five; evaluate only the selected
three, with A1 and B1 using the same typed D1 dependency and useful handwritten
result/effect oracles. Missing or mismatched unselected A2 is a required control.
Also exercise incomplete/empty coverage, conflicting roots, moderation, foreign
authority/namespace/target, duplicate rows/captures, budgets, tampering and
permuted candidate order. Compare semantic selections across separately signed
permutations, not snapshot-dependent plan identities.

## Consequences

- Catalog authority and candidate completeness become authenticated inputs.
- The private breaking change requires an explicit version advance and retained
  old-reader migration evidence; cached trust is never silently discarded.
- All five package owners and existing current-authority responsibilities stay
  unchanged. No additional package, public writer or production service appears.
- Actual installed archives and the closed source/conformance profile must be
  requalified before updated admission records or protected delivery.

## Rejected alternatives

- Set completeness in the Host from whichever artifacts loaded successfully:
  permits an undetected subset and changes solving semantics.
- Select the first/latest catalog row: hides ambiguity and prevents backtracking.
- Route dependencies independently across authorities: changes the signed input
  and introduces fallback outside this bounded profile.
- Keep schema 1 and 2 indefinitely or reset retained state for migration: adds
  needless policy branches or loses rollback/equivocation protection.
