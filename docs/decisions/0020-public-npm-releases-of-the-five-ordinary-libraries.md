---
id: ADR-0020
type: adr
status: accepted
owner: architecture
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-13
summary: Publishes the five admitted ordinary libraries to public npm as 0.x releases of exactly the qualified archives, with an API baseline, changelog and migration guide.
related:
  - ADR-0016
  - ADR-0017
  - ADR-0019
---

# ADR-0020: Public npm releases of the five ordinary libraries

## Context

ADR-0016 and ADR-0017 admitted five private `0.0.0` ordinary libraries through
installed-archive qualification. Both kept public npm publication deferred and
require any later publication to reverify the immutable package evidence.

On 2026-12-13 the product owner assigned the release of these packages as
supported libraries, end to end: from a version to a verified install from the
registry into a clean project. The owner selected the channel, public npm, and
the `@extension-foundation` scope, and created that npm organization. That is
the product-owner publication decision that the qualification ledger's
`UMEQ-015` waits for, limited to these five packages; this ADR records it. The
implementing agent selects the mechanism below under that assignment.

This ADR replaces exactly these clauses:

- ADR-0016, "Exact package admission": "private `0.0.0`" in the admitted
  identity, and "Public npm publication remains deferred."
- ADR-0017, "Exact ordinary libraries": "private `0.0.0`" in the admitted
  identity; and in its consequences, "Public npm publication" among the
  separate gates.

Package ownership, the admission basis, verification rules and every other
clause of ADR-0016, ADR-0017 and ADR-0019 stay as accepted.

## Decision

### Scope

These packages are published to the public npm registry under the
`@extension-foundation` scope:

| Package | Owner decision |
| --- | --- |
| `@extension-foundation/core` | ADR-0016 |
| `@extension-foundation/node-artifact` | ADR-0016, ADR-0019 |
| `@extension-foundation/catalog` | ADR-0017 |
| `@extension-foundation/node-catalog` | ADR-0017 |
| `@extension-foundation/artifact-planner` | ADR-0017 |

Publication is distribution of ordinary libraries on their admitted
`independent-replacement-or-release-lifecycle` basis. It admits no public plugin
SPI, stable contract, production extension Host, product authorization or
containment claim, and it does not satisfy the qualification ledger's
`phase-3-package-publication` gate for SDK, contract and conformance packages.
`UMEQ-012` stays open for stable contracts. For these five packages only, this
ADR answers `UMEQ-014` with ESM-only packages and explicit exports, and
`UMEQ-015` with individual packages published after admission evidence and
packed conformance.

### Versions and compatibility

Every package stays on `0.x`; the first public version is `0.1.0`. A breaking
change ships as a minor release, a fix as a patch. Each release carries a
changelog entry, and a breaking change also carries a migration guide. There is
no compatibility promise across minor versions, no compatibility shim and no
second parallel variant. A `1.0` line needs its own decision; the topology check
rejects any other version shape.

### Package identity

Each manifest has no `private` flag, an exact version, `Apache-2.0` with the
license file in the archive, the repository and package directory, Node engines
equal to the qualified runtimes (`>=24.22.3 <25 || >=26.12.1 <27`), the files
`dist` and `CHANGELOG.md`, and `publishConfig` with public access and
provenance. The topology check enforces this identity for every cataloged
package. Runtime dependencies stay exact through the dependency declarations,
and release preparation refuses an archive with an unresolved workspace or
catalog range.

### Public API control

The Foundation `package.public-api-compatibility` capability owns API
compatibility. Released baselines live in `architecture/public-api/`. Changesets
records intended version bumps in `.changeset/`. `pnpm release:version` is the
only writer of versions, changelogs and baselines; pull-request CI refuses a
baseline or changelog change without that package's version change.

### Exact bytes and channel

The public npm registry is the durable channel. GitHub Actions artifacts are
30-day intermediates.

A release publishes the archives that the main push of `Package conformance`
qualified, never a fresh pack, and only for a main commit whose `CI` push run
also succeeded. Preparation reverifies the package admissions online, selects
each archive by its versioned name, requires its SHA-256 to equal the evidence
policy, and checks the packed identity and resolved dependencies.

A version on npm never changes. When a main commit changes the bytes of a
package without a new version, that commit is not a release: preparation
reports the unreleased change and publishes nothing. The next release versions
every package whose archive changed.

Every registry write goes through the organization's reviewed publisher,
`agent-teams-ai/.github/.github/workflows/npm-publish.yml`, pinned by commit, in
the `npm` environment, which only `main` may deploy to, with npm Trusted
Publishing. It uploads under a candidate tag, reads the registry bytes back, and promotes `latest` only after
the caller installed the released versions from npm into a clean project,
type-checked them in NodeNext and Bundler modes and ran a consumer through the
catalog, planner, contribution and artifact boundaries. No npm token is stored
in the repository.

npm requires a package to exist before a Trusted Publisher can be configured.
The first version of a new package is therefore uploaded once by the owner,
interactively, from the exact prepared archive and without provenance. npm may
point `latest` at that first version during the upload, so for this one
version the consumer check runs right after it becomes visible: the next manual
release run verifies the registry bytes and the clean install. Later versions
are published only through the workflow and carry npm provenance.

### Shared-first placement

The organization publisher, the Foundation capability and Changesets are reused
unchanged. Only the archive selection and the registry consumer are local,
because they bind this repository's admission evidence and packages. A shared
"publish admitted archives" kit is not extracted until a second repository
publishes from admission evidence.

## Consequences

- Hosts and authors install exact released versions from npm instead of
  workflow artifacts or Git checkouts.
- Each release needs the two-step admission: push the source commit, then commit
  the resulting evidence. The release reuses that evidence and never repacks.
- The first `0.1.0` publication is pending interactive bootstrap and has no npm
  provenance; versions published later by the workflow have it. The initial
  `latest` tag may precede the installed-consumer check.
- Every change to a package's bytes needs a changeset, even a documentation
  change, or the next release waits for it.
- API changes are visible in pull requests through the baseline and the
  changeset. A released API cannot drift silently.
- The repository now owns a release lifecycle: changelogs, migration guides and
  registry incidents for five packages.

## Rejected alternatives

- Pack again inside the release workflow: the published bytes would no longer be
  the admitted bytes.
- Publish from a maintainer machine on every release: no provenance and no
  reviewed, repeatable path.
- An npm automation token in repository secrets: Trusted Publishing removes the
  long-lived credential.
- Start at `1.0.0`: it would promise compatibility that the 0.x stage does not
  have.
- One umbrella package: hosts that need only portable packages would install
  Node adapters, and package ownership would blur.
- Keep publication deferred until a stable plugin SPI exists: consumers would
  keep depending on unversioned artifacts while the SPI question is unrelated to
  these ordinary libraries.
