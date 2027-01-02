---
id: ADR-0033
type: adr
status: accepted
owner: architecture
summary: Releases the shared plugin Host and the author Kit to public npm in the first common 0.3.0 release under the owner's intermediate release decision.
related:
  - ADR-0020
  - ADR-0024
  - ADR-0027
  - ADR-0028
  - ADR-0030
approved_by: product-owner
accepted_at: 2027-01-02
---

# ADR-0033: Intermediate public release of Host and Kit

## Context

[ADR-0020](0020-public-npm-releases-of-the-five-ordinary-libraries.md) publishes five
ordinary libraries. [ADR-0027](0027-release-platform-packages-from-checked-archives.md)
adds one version line for every package of this repository, but keeps `host` and `kit`
outside the released list until the complete fixture run of
[ADR-0028](0028-qualify-the-plugin-platform-on-fixtures-before-applications.md).
[ADR-0030](0030-author-kit-package.md) keeps `kit` private for the same reason.

On 2027-01-02 the product owner chose an intermediate public release now: a consumer
project must be able to install `core`, `host` and `kit` from npm and use plugins. npm
has `core` `0.2.0`; `host` and `kit` have never been published. Their absence blocks
every consumer project that follows the published documentation.

## Decision

1. `@extension-foundation/host` and `@extension-foundation/kit` join the released list
   of [ADR-0027](0027-release-platform-packages-from-checked-archives.md). They leave
   `private`, enter the Changesets fixed group and receive the first common version
   `0.3.0` in one release with the five existing packages.
2. The release publishes the admitted archives of the `Package conformance` run of the
   same `main` commit through the reviewed publisher of
   [ADR-0020](0020-public-npm-releases-of-the-five-ordinary-libraries.md). No gate is
   weakened: both `CI` and `Package conformance` must succeed, a clean rebuild must
   equal the tested archives, and the registry is read back before `latest` moves.
3. The existing Node engines, license, repository, exports and provenance fields
   of ADR-0020 apply unchanged. The five libraries keep their public API baselines
   in `architecture/public-api/`. The intermediate Host and Kit release adds no
   baseline for them: their current entry points reference internal types that
   would first have to become a curated public surface. A separate decision adds
   those baselines before the API is treated as stable.
4. The first version of each of these two packages needs the interactive owner
   bootstrap from `docs/architecture/package-releases.md`, because npm cannot configure
   a Trusted Publisher before the package exists. The subsequent manual `npm release`
   reconciles the bootstrap and promotes `latest`.
5. This is an intermediate `0.x` release. It admits no stable public plugin SPI, no
   production Host or authorization claim and no widening of ADR-0028.

### Replaced clauses

| Decision | Replaced | Remains |
| --- | --- | --- |
| ADR-0020, "Scope" | The five-package table for this release; `host` and `kit` join it | The channel, the publisher and every other clause |
| ADR-0027, item 6 | "`host` and `kit` enter it only after the complete fixture run of ADR-0028" | Every other item, including the shared version and removed evidence files |
| ADR-0030, item 3 | "It is private and not released until the plugin platform is qualified on fixtures" | Items 1 and 2 and the Consequences |

## Consequences

- A consumer project installs `core`, `host` and `kit` from npm by exact version.
- The release PR contains the one shared version bump and changelogs; it changes no
  package source. The Host and Kit public API baselines remain a follow-up before
  the API is called stable.
- The Host and Kit archives tested by `Package conformance` are the ones published.
- Publication needs two owner interactions for the two new package identities: the
  interactive bootstrap upload and the Trusted Publisher configuration.

## Rejected alternatives

- Release `core` alone: a consumer project still could not install the Host or use
  plugins.
- Keep the ADR-0028 fixture gate: the owner chose the intermediate release now and the
  fixture run continues as qualification evidence, not as a publication gate.
- Publish from a maintainer machine again for later versions: provenance and the
  reviewed publisher remain the only routine path.
