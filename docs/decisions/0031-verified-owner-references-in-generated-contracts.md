---
id: ADR-0031
type: adr
status: proposed
owner: architecture
summary: Proposes verified owner references and safe settings projections for generated plugin contracts.
related:
  - ADR-0030
  - ADR-0024
---

# ADR-0031: Verified owner references in generated contracts

## Context

[ADR-0030](0030-author-kit-package.md) assigns plugin and contract packaging to Kit and says the same manifest
produces the same contract bytes. Generated contracts must also preserve the typed dependencies of an opened
operation: omitting its `uses`, binding, or limit changes what a consumer can express. Those descriptors already
belong to their public owner. Repeating their schemas in another author-maintained list creates another source of
truth. Settings add a separate constraint: a type may be useful to a consumer while its defaults, values and other
metadata remain private to the plugin's Host.

This proposed successor changes the generation-input consequence of ADR-0030. It does not change that accepted
record or the ownership and Host boundaries it establishes. If accepted, the rule becomes deterministic generation
from the same **validated, versioned inputs and generator version**, including owner references and safe public
settings projections; a bare legacy manifest is not always a sufficient input.

## Decision

- Kit records references derived from actual descriptors: the owner package identity, version, public export path,
  content and admitted dependency closure. Generated SDKs import those exports rather than copy owner schemas.
  Local operation dependencies are retained as local references, with invalid and cyclic dependencies rejected.
- The supported owner surface uses static ESM imports and re-exports, literal specifiers and supported public
  member paths. Package declarations, installed versions, selected exports and closure bytes must agree. Declared
  semver ranges are checked against resolved versions; a range alone is not an exact identity. Unsupported,
  ambiguous, unresolved or changed graphs fail closed. The Kit's verified compiler and framework base are tooling
  boundaries, not embedded dependencies in the plugin archive.
- Trusted `check` and `pack` inspect the actual author definition graph and verify selected public descriptors.
  Managed `use` of an archive with external owner references requires explicit project trust and verifies the
  installed owner graph and selected exports before writing the SDK. Static drift checks do not use the network.
  This is dependency custody for a supported, reviewed project, not confinement of hostile JavaScript or proof of
  archive authorship.
- A settings field is private by default. The owner may explicitly publish its supported exact type with
  `publicType: true` in the original settings declaration. The SDK projection contains only approved field names,
  safe structural types and secret markers; it excludes defaults, values, labels, endpoints and other value-bearing
  schema metadata. An unsupported exact type or an unapproved settings reference fails with a diagnostic.
- Core owns descriptor and manifest contracts; Kit owns author verification and generation. Host admission,
  grants, object policy and original settings remain Host responsibilities. This decision does not add authority
  to a generated SDK or copy an executable dependency into a plugin archive.

## Consequences

Kit can reproduce SDK bytes offline from the same validated input with the same generator. Owner verification is
performed at the trusted boundary before those inputs are admitted, not by arbitrary execution during offline
generation. Dependency or export changes require review and can require a new producer archive and SDK. Historical
archives remain unchanged; when an opened operation uses dependencies but lacks the required references, Kit
reports an actionable error instead of inventing an untyped dependency. The
[generated contract migration](../architecture/generated-contract-migration.md) describes the author path.

Acceptance, release and adoption still require their applicable reviews, retained standard evidence, gates and
versioning. The current fixture checks do not establish a production Host adoption or broad stable SPI.

## Rejected alternatives

- Maintain a second author list of dependency schemas: the descriptors and their types could diverge from the owner.
- Drop types or emit empty settings to keep legacy generation working: consumers would receive an inaccurate API.
- Execute arbitrary imports during offline generation or drift checking: reproducibility and the stated trust
  boundary would be lost.
