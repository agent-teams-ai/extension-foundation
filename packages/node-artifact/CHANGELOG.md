# @extension-foundation/node-artifact

## 0.1.0

### Minor Changes

- First public npm release. The API and behavior are the ones the admitted
  `0.0.0` archives qualified. What changed is the package identity: the package is
  no longer private, has an exact version, ships the Apache-2.0 license and
  declares its repository, supported Node versions and npm provenance. No earlier
  version was published, so there is nothing to migrate.
- Export the `ArtifactIdentityFacts` type. `VerifiedArtifactFacts` and
  `VerifiedWasmArtifactFacts` already extend it, so its fields were public but the
  type itself could not be named.
