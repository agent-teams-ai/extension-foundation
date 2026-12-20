---
"@extension-foundation/core": minor
"@extension-foundation/artifact-planner": minor
"@extension-foundation/node-artifact": minor
---

Core removes the legacy five-field matcher and result types, keeps schema-2 bytes unchanged, and adds createPointContribution for owner-bound authoring. Migrate active authors and receivers using the point compatibility migration guide; retain historical archives unchanged.

Artifact planner adds release-bound exact point offers and requirements to the existing solver and advances to policy v3. Previous input/prior-plan policies refuse; rebuild from verified inputs and explicitly authorize changed bindings. This policy/manifest break is separate from Core's API removal. See docs/architecture/point-compatibility-migration.md and ADR-0021.

Node artifact adds explicit WasmArtifactOptions captureProfile selection: the default wasm-module-v1 stays single-module, while opted-in wasm-module-assets-v1 allows bounded verified inert assets. Facts distinguish captureProfile from the unchanged executableProfile. The required VerifiedWasmArtifact.readAsset method provides detached access to those assets, following existing Node artifact semantics. Update typed handle implementations; unknown paths refuse. This public type change receives a minor release without expanding the qualified Wasm ABI, execution or production profile.
