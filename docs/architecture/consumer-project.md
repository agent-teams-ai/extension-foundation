---
id: architecture.consumer-project
type: architecture
status: proposed
owner: architecture
summary: Installs the released packages by exact version in one clean project and uses the author Kit and the shared Host to run a plugin.
related:
  - ADR-0033
  - ADR-0027
---

# Consumer project

## Purpose

One clean project installs `@extension-foundation/core`, `@extension-foundation/host`
and `@extension-foundation/kit` by exact version from npm, then uses the Kit to
create, check, pack and try a plugin.

## Boundaries

The application owns its places, permissions, storage and interface. The released
packages provide contribution contracts, the shared Host engine and author tools.
This project makes no stable public plugin SPI or production Host claim
([ADR-0033](../decisions/0033-intermediate-public-release-of-host-and-kit.md)).
Every released package shares one version line
([ADR-0027](../decisions/0027-release-platform-packages-from-checked-archives.md));
pin exact versions because a minor release on `0.x` may break the API.

## Structure

Start in an empty directory with an ESM `package.json` that declares `"type": "module"`
and `"private": true`. Install the exact published versions; the release guide
`docs/architecture/package-releases.md` holds the verified compatible set.

```sh
npm install --save-exact @extension-foundation/core@0.3.0 @extension-foundation/host@0.3.0
npm install --save-dev --save-exact @extension-foundation/kit@0.3.0
```

Create the files of a plugin for a place of the application, review the folder and
its dependencies, then check and pack it. A new project grants no trust in its own
manifest, so pass `--trust-project` only after that review.

```sh
npx extension-kit create my-plugin --id acme/review
cd my-plugin
npm install
cd ..
npx extension-kit check --trust-project my-plugin
npx extension-kit pack --trust-project my-plugin --out dist
npx extension-kit try --trust-project my-plugin
```

`try` installs the plugin into a disposable in-memory Host and answers one bounded
result; it needs no application. An application imports `openHost` from
`@extension-foundation/host`, supplies storage, files, capabilities, rights, history
and secrets, and admits the archive the Kit packed. The entry points, the storage
adapters of `./testing` and the guaranteed Host behavior are described in
[the Host guide](../../packages/host/README.md). Plugin authoring rules, the
generated contract package and the exact CLI answers are in
[the Kit guide](../../packages/kit/README.md).

## Operational implications

- The Host and the Kit carry `@extension-foundation/core` as an exact dependency of
  the same version set, so update the three packages together.
- A version is immutable on npm. A commit that changes package bytes needs a new
  version and a changeset before it can be released again.
- The first upload of the Host and the Kit was an interactive owner bootstrap; later
  versions come from the reviewed release workflow with npm provenance.
- A failed or interrupted release is repaired through `npm release` on the same
  `main` commit, never by repacking or by replacing a recorded archive.

## Related decisions

- [ADR-0033](../decisions/0033-intermediate-public-release-of-host-and-kit.md)
- [ADR-0027](../decisions/0027-release-platform-packages-from-checked-archives.md)
- [ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
- [ADR-0024](../decisions/0024-shared-plugin-host-and-six-actions.md)
