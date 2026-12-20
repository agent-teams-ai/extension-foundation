---
id: ADR-0021
type: adr
status: accepted
owner: architecture
summary: Retires legacy Core contribution API and binds planner point compatibility to selected owner releases.
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-20
related:
  - ADR-0016
  - ADR-0017
  - ADR-0020
  - ADR-0019
---

# ADR-0021: Release-bound point compatibility and Core API migration

<!-- cspell:words Qaspa QASPA -->

## Context

The owner assigned the December 20 PLAN, CORE and JOIN delivery to remove the
legacy Core route and resolve release compatibility before execution. The
implementation and EF migration cards in the Qaspa plugin platform programme
supply that bounded assignment; the implementing agent records the mechanism
under the same delegated acceptance model as ADR-0020. The later owner
clarification requires the full user journey in a TEST Host with emulated
identities/data and real GM, EF, LMU and isolation mechanisms where claimed.
No real product adoption or production Host is required or authorized here.

This successor replaces only ADR-0016's "Contribution compatibility" choice of
the five-field descriptor/API as the active Core path. Exact revision agreement,
trusted owner validators, whole-batch refusal, frozen snapshots and every other
accepted admission/trust/publication boundary remain effective. ADR-0017's
planner ownership is retained and extended with the release compatibility facts
below. The accepted source bytes of ADR-0016, ADR-0017 and ADR-0020 stay frozen.

The originally verified EF base is
`da5a3d667074336a64d62df70aa03d8f60c14400`. Final integration source and exact
API approval fingerprints are retained separately with candidate evidence; this
assignment context does not freeze an unfinished integration checkpoint. The governing local assignment
packet is Qaspa's `QASPA_TS_WALLET_PLUGIN_IMPLEMENTATION_2026-12-20.md`,
`QASPA_TS_WALLET_PLUGIN_EF_MIGRATION_PLAN_2026-12-20.md` and
`QASPA_TS_WALLET_PLUGIN_PLATFORM_PLAN_2026-12-20.md` under its
`docs/product/research/`. These dated task cards provide assignment context;
they do not replace immutable accepted authorities or exact candidate evidence.

## Decision

### Single Core route

The active API is `matchPointContributions`, `contributionsForBinding` and
`createPointContribution(point, binding, { id, payload, required? })`. The
constructor copies the selected owner's exact point and operation/data binding;
`required` defaults to `true`. It constructs inert author data and grants no
execution authority. Trusted receiving validation still checks actual bytes.

Remove `matchContributions`, `CompatibilityFailure`, `CompatibilityResult`,
`SelectedContribution` and `OmittedContribution` from both public barrels and
built artifacts. Retain `OwnerContract`, shared metadata/limits and the modern
point types. No compatibility shim, hidden reader or second parallel path ships.
Existing schema-2 carriers retain their bytes and meaning: point id/revision,
operation, data-contract id/revision, required flag and payload stay explicit.
Untagged five-field, schema-1 and unknown-version input must fail before
owner validators or execution. Historical archives remain replay evidence.

### Release-bound planner policy

Each release declares `pointOffers` with point/revision, supported operations
and data-contract/revision. Each `pointRequirements` row names an exact Host or
plugin owner (`publisher` and `id`), exact point/revision, operation and
exact data-contract/revision, plus explicit optionality. Fixed Host inventory
is distinct from selected plugin-release offers. A same-name plugin with another
publisher cannot satisfy the requirement.

Constraints belong to the selected consumer version and enter the existing
PubGrub problem with its other dependencies. No greedy post-selection repair,
second solver, module graph or runtime service registry is added. Required
incompatibility prevents a solution. Optional absence may omit a missing provider
or exact point revision; a present invalid operation/data binding or wrong
publisher refuses with `incompatible-point-binding`.

Use `extension.artifact-planning/v3` and `extension-artifact-planner-v3`.
Earlier input and prior-plan policies refuse with `unsupported-policy`; legacy
`extensions` manifests refuse with `invalid-release-manifest`. Canonical results
and prior plans carry mandatory `pointBindings` identifying the exact consumer,
requirement, provider when bound, and `bound`/`absent` status. Changed bindings
require the consumer's explicit `changes.rebind` permission and a rebind delta.
Re-evaluation uses current verified inputs; changing a policy string does not
migrate a prior plan.

### Explicit Wasm capture profiles and inert assets

Keep the default `wasm-module-v1` capture profile's exactly-one-module rule.
Add an opt-in `wasm-module-assets-v1` capture profile through exported
`WasmArtifactOptions extends NodeArtifactOptions` on the existing
`createWasmArtifactVerifier` factory. Optional `captureProfile` defaults to
`wasm-module-v1`; unknown values refuse with `artifact.input` before I/O.
Both profiles preserve the qualified target, media type and 65,536-byte module
limit. Only the opted-in profile permits existing bounded inert assets beside
that one module: at most 16 files, 8 MiB total and 4 MiB per asset, with the
existing media-type and executable-suffix refusals. No second module is allowed.

Facts retain `executableProfile: 'wasm-module-v1'` and add `captureProfile`
distinguishing the two capture profiles. Capture closure and execution ABI are
separate facts. This supersedes exactly ADR-0019's one-layer closure clause
for the opt-in profile; the default closure and all finite native sum ABI,
policy, authority and execution limits remain unchanged.

Add `readonly readAsset: (path: string) => Uint8Array` to
`VerifiedWasmArtifact` in `@extension-foundation/node-artifact`. It follows the
existing `VerifiedNodeArtifact.readAsset` contract: return a detached copy of
an already captured verified inert asset; refuse an unknown asset with
`artifact.input`. It does not refetch content, reopen staging paths, expose
module bytes through the asset route or execute code. `copyModule` remains the
module access boundary and the consuming executor retains ABI validation,
isolation and execution ownership. Staging cleanup completes before returning
the verified handle; no handle `close` method or new resource owner is added.

The full TEST journey needs verified metadata beside the module. That missing
capture/read capability belongs to the artifact owner, rather than a
product-local second verifier. This narrow extension reuses the existing asset
capture limits and validation, approximately 20–50 implementation LOC plus
profile/default/limits, detached-copy and unknown-path rejecting checks. No
broader Wasm execution or production profile is admitted.

### Ownership and release control

Core owns inert exact contribution admission. Artifact planner owns portable
release compatibility and selection. Owners retain payload semantics and
operation guarantees; GM owns module composition, LMU owns update coordination,
and the TEST/product Host owns authorization, effects, resource custody and
physical cleanup. No stable SPI, production runtime admission, universal
isolation claim or new package is created.

The compatibility mechanisms reuse the existing Core and planner libraries: approximately
100–200 Core implementation LOC and 200–500 planner implementation LOC plus
qualification. This keeps consumers dependent on narrow public contracts while
avoiding a product-local compatibility engine; it costs a coordinated breaking
upgrade. Product orchestration and storage remain outside those packages.
Estimates are planning bounds, not measured evidence or delivered test claims.

Core export removal is an API break even though schema-2 bytes are preserved.
Planner manifest/policy/prior-plan semantics are a separate break. Adding the
required Wasm handle method also changes the public type contract and is treated
as a break by the conservative API gate. These three changed packages need
minor 0.x changesets, a migration guide and independently bound exact API
approval fingerprints where the Foundation gate requires them. Do not edit a
released baseline or version by hand. ADR-0020's release writer, archive
admission, registry verification and consumer checks remain mandatory.

## Consequences

- Authors select an owner binding once; receivers retain independent checks.
- Hosts must rebuild prior plans under v3 and explicitly authorize rebinding.
- Old five-field installations stay on their supported old Host or remain
  disabled until an owner supplies a semantic mapping and newly signed release.
- TEST qualification must distinguish implemented, executed, published and
  adopted states; this decision alone proves none of those outcomes.

## Rejected alternatives

- Infer every old descriptor as `add`: it invents owner semantics.
- Keep a fallback reader: it preserves the ambiguity this assignment removes.
- Repair incompatible selected versions after solving: it can miss a valid
  lower version and makes the lock depend on hidden selection policy.
- Require a real product before TEST qualification: it contradicts the bounded
  owner assignment and does not establish the missing mechanism evidence.
