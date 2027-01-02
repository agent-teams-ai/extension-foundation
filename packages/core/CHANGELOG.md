# @extension-foundation/core

## Unreleased

- Breaking: `menuAction` requires a run operation and rejects views and
  `defineItem`. Use a view kind such as `panel` for displayed content and rebuild
  dependent contract packages/manifests. See the migration section in README.
- Breaking: `defineReadableState` requires its public, typed `initial`; rebuild
  generated contracts to carry the manifest default before the first live read.
- Add page, settings-section, widget and panel kinds, and a browser-safe view
  context with stable read-only state, canonical prepared calls and scoped close.

## 0.4.0

### Minor Changes

- 5b45430: Export `contractMiss`, `unmetNeeds` and `UnmetNeed` from the manifest feature so the Host features share one declared-need contract rule instead of importing another feature's contracts.

## 0.3.1

### Patch Changes

- b40fad5: Move the shared GET MODULAR cohort to the published 2027-01-02 npm releases: `@get-modular/core` and `@get-modular/assembly` 0.10.1, `@get-modular/resources` 0.3.2, `@get-modular/conformance` 0.7.2, `@get-modular/effect` 0.4.2 and `@get-modular/observation` 0.3.1. The temporary vendored `file:` archives of the 5303c6b7 local pack are removed; `live-module-updates` stays on the published 0.6.0 until 0.6.1 is released.

## 0.3.0

### Minor Changes

- 13ee49b: Compare checked projects with an inert prior plugin archive using `check --against`, and explain persistent-state changes and reverse-step risks with the shared core data planner.
- 97362b3: Add `describeCapability`, `limitCovers` and the optional `settings` of `createContext`.
- 96d2769: Add `@extension-foundation/core/run` (`createContext`, `runLogic`) to run plugin logic without a Host, and export `CallError` and `attempt` from the root.
- 62575e2: Add `core/ui` with the types of the 13 standard components and `core/ui/react` with the components and the
  `useValue` and `useCall` hooks. React is an optional peer dependency.
- a82786f: Add the `http.request` capability of the platform.
- 512adf1: Expose the existing bounded `snapshotMetadata` copier and its plain-data types for receiver-owned validation. It rejects non-inert properties without reading accessors and returns a detached frozen snapshot. Host consent choices reuse this boundary before applying their own closed field and audience rules.
- 64d195c: Add `readManifest`, which reads a plugin manifest within fixed limits, and `compareSchemas`.
- f9e4bbd: Expose the shared persistent-state inventory planner and bounded projection for explicitly requested rollback. Host and author tools use the same compatibility and lineage rules; no automatic data conversion is introduced.
- 8561a23: Add the plugin contract: capabilities, places, operations, events, state, settings, plugin descriptions and manifest types.
- bf513f1: Add `describePlugin`: it builds the manifest of a plugin from the description in `plugin.ts` and reports every problem at once.
- 8561a23: Add the manifest schema, canonical JSON and the list of allowed schema words.
- dbbe84b: Add the names and path rules of a plugin package, `manifestText`, `packageDigest` `withoutTexts` and `isExportName`.
- d0a9da6: Share portable package entry and complete inventory validation through
  `createPackageEntryGate`, `checkPackageContents` and `packageLimits` in core.
  Host and Kit now reject the same malformed packages before installation or
  contract generation. IO, hashing and source trust remain adapter responsibilities.
- 953de12: A state may name `steps`, made by `defineStep`, that change its stored values and may go back; the manifest lists them and `readManifest` checks them.

### Patch Changes

- 5f2a8fc: `readManifest` refuses a `version` or `builtWith` that is not an exact version. Both are written into file names and
  package files. `isVersion` is exported.
- e88cdd0: `core/ui/react` no longer imports the component schemas at run time, so a view bundle does not carry TypeBox.
- e8d4e67: Publish the optional React peer as `>=19.0.0 <20` instead of one exact version.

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

## 0.1.0

### Minor Changes

- First public npm release: exact package identity, Apache-2.0 license,
  repository and supported Node versions. No earlier version was public.
  The initial upload uses the owner bootstrap without npm provenance; later
  versions use the trusted publisher.
- Private archive migration: the selected core uses receiver-free owner
  predicates and recursively readonly admitted payloads, and attributes
  schema-2 single-entry refusals without exposing payloads or exceptions.
  Bind receiver-dependent methods, edit author-owned data rather than the
  admitted snapshot, and narrow batch versus entry failures. Schema-1 failure
  remains reason-only. The serialized carrier's revisions are independent of
  the package version.
- `contributionsForBinding` selects exact admitted bindings without running
  validation again. `PointContributionFor<Point>` derives the author carrier
  from the same literal owner descriptor as the readonly selected type.
  Recompile against the exact selected release; do not assume older private
  `0.0.0` archives have an identical API.
