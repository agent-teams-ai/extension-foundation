# @extension-foundation/artifact-planner

## 0.4.0

### Patch Changes

- Updated dependencies [5b45430]
  - @extension-foundation/core@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [b40fad5]
  - @extension-foundation/core@0.3.1

## 0.3.0

### Minor Changes

- ebd264b: Add `releaseFrom`, `releaseManifest` and `affectedChain`; a release ID may have 200 characters.

### Patch Changes

- Updated dependencies [13ee49b]
- Updated dependencies [97362b3]
- Updated dependencies [5f2a8fc]
- Updated dependencies [96d2769]
- Updated dependencies [e88cdd0]
- Updated dependencies [62575e2]
- Updated dependencies [a82786f]
- Updated dependencies [512adf1]
- Updated dependencies [64d195c]
- Updated dependencies [f9e4bbd]
- Updated dependencies [8561a23]
- Updated dependencies [bf513f1]
- Updated dependencies [8561a23]
- Updated dependencies [dbbe84b]
- Updated dependencies [e8d4e67]
- Updated dependencies [d0a9da6]
- Updated dependencies [953de12]
  - @extension-foundation/core@0.3.0

## 0.2.0

### Minor Changes

- 76b734d: Core removes the legacy five-field matcher and result types, keeps schema-2 bytes unchanged, and adds createPointContribution for owner-bound authoring. Migrate active authors and receivers using the point compatibility migration guide; retain historical archives unchanged.
  
  Artifact planner adds release-bound exact point offers and requirements to the existing solver and advances to policy v3. Previous input/prior-plan policies refuse; rebuild from verified inputs and explicitly authorize changed bindings. This policy/manifest break is separate from Core's API removal. See docs/architecture/point-compatibility-migration.md and ADR-0021.
  
  Node artifact adds explicit WasmArtifactOptions captureProfile selection: the default wasm-module-v1 stays single-module, while opted-in wasm-module-assets-v1 allows bounded verified inert assets. Facts distinguish captureProfile from the unchanged executableProfile. The required VerifiedWasmArtifact.readAsset method provides detached access to those assets, following existing Node artifact semantics. Update typed handle implementations; unknown paths refuse. This public type change receives a minor release without expanding the qualified Wasm ABI, execution or production profile.
  
  Core also exports isContributionOperation as the canonical closed operation guard.
  Planner uses that shared public guard and ContributionOperation types, adds the
  Core dependency, and rejects unknown release or Host operation values before
  solving. Upgrade both minor releases together; packed qualification binds the
  exact Core dependency rather than an older npm archive.

### Patch Changes

- Updated dependencies [76b734d]
  - @extension-foundation/core@0.2.0

## 0.1.0

### Minor Changes

- First public npm release. The API and behavior are the ones the admitted
  `0.0.0` archives qualified. What changed is the package identity: the package is
  no longer private, has an exact version, ships the Apache-2.0 license and
  declares its repository and supported Node versions. No earlier version was
  published, so there is nothing to migrate. This first version is uploaded by
  hand and has no npm provenance; later versions are published with it.
