# @extension-foundation/core

## Unreleased

- Breaking: `menuAction` requires a run operation and rejects views and
  `defineItem`. Use a view kind such as `panel` for displayed content and rebuild
  dependent contract packages/manifests. See the migration section in README.
- Breaking: `defineReadableState` requires its public, typed `initial`; rebuild
  generated contracts to carry the manifest default before the first live read.
- Add page, settings-section, widget and panel kinds, and a browser-safe view
  context with stable read-only state, canonical prepared calls and scoped close.
- A trusted view adapter can preserve an uncertain call failure during abort;
  ordinary cancellation and untrusted external signal reasons keep their existing behavior.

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
