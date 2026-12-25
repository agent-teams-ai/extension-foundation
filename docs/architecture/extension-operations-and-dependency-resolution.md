---
id: architecture.extension-operations-and-dependency-resolution
type: architecture
status: proposed
owner: architecture
summary: Proposed semantics for Add, Observe, Decorate and Replace, plus a bounded artifact dependency planner and the Host invocation boundary.
---

# Extension Operations, Dependency Resolution, And Invocation

<!-- cspell:words PubGrub Yarn SpanProcessor HashiCorp OpenTelemetry reification DependencyProvider MPL unregister wasm32 -->

## Plugin platform successor, 2026-12-25

The proposed [plugin platform plans](plugin-platform/README.md) continue this work with
six actions instead of Add, Observe, Decorate and Replace, once ADR-0024 is accepted.
Sections below keep their dated scope and evidence.

## Point compatibility successor, 2026-12-20

[ADR-0021](../decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
and its [ADR-0022 successor](../decisions/0022-complete-point-binding-and-author-snapshot-semantics.md)
own the single modern Core API and complete release-bound planner v3 policy.
The [migration guide](point-compatibility-migration.md) separates export removal
from manifest/prior-plan changes. Earlier matcher, v2 policy and private-package
sections below retain their dated historical scope; they are not upgrade recipes.
This delivery targets the complete user journey in a TEST Host with emulated
identities/data and real GM/EF/LMU/isolation mechanisms where claimed. Real
product adoption and production Host admission remain outside scope. Unsupported
isolation/runtime profiles remain explicit; this note claims no completed tests,
release, production adoption or stable SPI.

**Status:** proposed public contract design with qualified private C6a implementations,
2026-12-09. This document is not an accepted ADR, released SPI or permission to
claim universal isolation/live replacement. Implemented sources and executed
evidence are separated below. It refines OD-003 and the
[contract-first execution programme](plugin-delivery-plan.md#contract-first-execution-programme-2026-12-09).

**Current implementation route, 2026-12-12:** the
[accepted-plan coverage](plugin-delivery-plan.md#accepted-plan-coverage) maps this
design's C0–C6 cards to the delivered private profile and later owner work.
ADR-0017 now owns the ordinary artifact-planner and catalog packages; the
December 9 fixture paths, counts and runtime receipts below retain their exact
historical scope. They do not replace today's package guides or reopen a
completed private implementation.

## 1. Design conclusion

Support **Add, Observe, Decorate and Replace in the contract model from the
first SPI design**. They are not four interchangeable callback types and
must not be represented by one untyped extension payload. Each operation has
different cardinality, ordering, authority, failure and lifetime semantics.

The first SPI contract vocabulary includes all four operations. Each
owner-defined extension point declares the subset it supports, and the Host
rejects an unsupported operation before loading executable code. This commits
the semantics and wire vocabulary early without claiming every Host/runtime
profile implements all four immediately. Qualification should exercise each
operation with a small discriminating fixture; production activation remains
profile- and owner-admitted.

The composition model for an extension point that opts into all four is:

1. Select one admitted base implementation for a Replace-capable slot.
2. Apply the explicitly bound Decorate chain around that implementation.
3. Expose independent Add contributions through their own typed collection.
4. Publish Observe notifications outside the execution path; observers cannot
   alter the result, authority or success of the operation.

The order above describes conceptual composition, not a universal pipeline:
an extension point that has no Replace slot or Decorate operation simply omits
those stages. The contract declares its supported operations and exact binding.

This preserves an important distinction: **extension semantics belong to the
owner of the capability; extension discovery, artifact identity and
compatibility belong to EF; module/capability composition belongs to GM;
update/retirement coordination belongs to LMU; actual grants, effects and
canonical state belong to the product Host.**

### Private C6a implementation status

The selected private C6a evidence matrix is closed.
[EF #84](https://github.com/agent-teams-ai/extension-foundation/pull/84) and
[LMU #56](https://github.com/agent-teams-ai/live-module-updates/pull/56) are merged
with their resulting-main checks passed. The delivery
plan's [December 9 checkpoint](plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09)
owns exact source, run, artifact and historical-failure identities.

| Boundary | Qualified private implementation | Evidence limit |
| --- | --- | --- |
| Contract/admission | Separate private contract, generated schema predicate and admission adapter; independent compiled author and two owner payload semantics; complete EF CI and Node 26/24 package qualification passed at `c7add1a6` | Two payloads are not two independent public-SPI implementations |
| Artifact planning | Actual PubGrub 0.4.0/Rust 1.92.0 WASM with npm-semver and exact locks; one installed archive passed 61 handwritten cases and 104 actual calls in each of Node and Chromium, including native Worker controls | The exact retained `c7add1a6` archive also passed the signed continuous lifecycle; no product performance-fit or universal browser claim follows |
| Observe | One shared bounded policy, composed/PG adapters, independent LMU roots, exact activation/generation and current disclosure checks; 11 composed cases and actual authored callback/reconstruction evidence | Transient delivery; loss of original native custody remains a refusal/debt boundary |
| Signed four-operation binding | Real signed inert manifests and installed planner precede evaluation; literal Add/Observe/Decorate/Replace exports bind to each generation; final signed campaign passed 24 cases and two rejecting controls | Private TEST profile; no stable SPI or production Host gate is satisfied |
| Persisted joined lifecycle | Exact canonical receipt in the existing PostgreSQL installation description/CAS; actual `9bc0ea48` native journey and fresh resulting-main rerun passed | Direct Linux x64 Node/PostgreSQL 19; existing separate cohort crash guarantees are not expanded into a new four-hook child RPC protocol |

The [shared Observe policy](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/composed-document/hosts/observation/policy.ts)
owns queue data and workload admission. LMU owns admitted work, settlement
and retirement; Resources/native owners release physical resources. Initial
delivery validation precedes native preparation; exact activation/generation/
current-authority checks repeat after every asynchronous preparation before
disclosure. A dropped stale delivery must not probe the successor's document.
Admitted A work remains legitimate after B becomes current when its actual
authorization still holds.

The [existing PG crash case](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/observation-recovery.ts)
first proves observer-only retained A before serving-Host loss, then joins the
surviving original Campaign owner's native disposition and reconstructs B
with a new epoch/registration and empty transient queue. No durable replay or
recovery after loss of the original native custody owner is claimed.

The composed fixture's observer deactivation affects Observe only; whole-Host
scope close affects all hooks. Actual installation disable/remove/restart uses
the original PostgreSQL owner/receipts. The
[continuous journey](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-lifecycle-cases.ts)
now carries the same admitted artifact/lock through useful A, rejected B, useful
B with held A, disable/remove and restart. The
[completed native run](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48436638407/job/148777078840)
passed 132 tests with zero skips; its complete PG campaign has 53 passed rows
and 11 expected rejecting controls. Both four-operation lifecycle and invalid
output/no-fallback rows passed. Sibling useful work and user data were preserved.

The [shared planner](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/plugin-contract/plugin-planning.ts)
and installation owner retain the original bounded canonical string inside
the existing description. SQL install acceptance binds actual domain/basis;
preparation/bootstrap reproduce the stored description and signed artifact
without regenerating the lock or selecting a newer release. The actual
fresh-process bootstrap observed zero solver calls. Explicit new installs
retain their own planning step. The finite universe is prior selected entries
plus the incoming release; a verified-history cache does not expand it.

Cold inert verification checks its original owner lifetime and the installation
SQL CAS without requiring an already serving domain. Preparation, evaluation
and fresh invocation admission still require current authorization. The focused signed probe
accepted metadata with serving authority denied, then refused preparation with
zero evaluation; the final native journey supplies the broader integration proof.

Ordinary disable closes fresh calls/registrations and drops queued Observe data.
Already admitted read-only A and actual authored callback Promises retain their
original roots/native acquisition until settlement. The journey observed removal
refusal while held, original asset release after settlement, exact receipts and
tombstones across disabled/removed restarts, and no transient replay. A Host-only
hold after discarding the authored Promise would not establish that lifetime.
No new public SPI, permission store, lifecycle runtime or JavaScript isolation
is introduced. C6b and product adoption retain their separate admission floor.

## 1.1 Current source inventory and reuse boundary

C0 inspection found the following existing mechanisms. They are the starting
point, not implementation tasks to repeat:

C0 source snapshot (main, observed 2026-12-09):

| Repository | Observed commit |
| --- | --- |
| [Extension Foundation](https://github.com/agent-teams-ai/extension-foundation/tree/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71) | `6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71` |
| [Get Modular](https://github.com/agent-teams-ai/get-modular/tree/7ff3706f2dcd8ecba903b088c2ff4012f05fb991) | `7ff3706f2dcd8ecba903b088c2ff4012f05fb991` |
| [Live Module Updates](https://github.com/agent-teams-ai/live-module-updates/tree/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b) | `bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b` |
| [Engineering Foundation](https://github.com/agent-teams-ai/engineering-foundation/tree/89a71d547d4e11f3f06f37ae44e3503b0906991e) | `89a71d547d4e11f3f06f37ae44e3503b0906991e` |
| [Orchestrator](https://github.com/agent-teams-ai/agent-teams-orchestrator/tree/e53033ba354cb7d312a15e2d409695b46f641e01) | `e53033ba354cb7d312a15e2d409695b46f641e01` |
| [Agent Runtime](https://github.com/agent-teams-ai/agent-runtime/tree/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a) | `fd4c9b7d16a9363303c6f32fe188970d61c8cd6a` |
| [Custody Keeper](https://github.com/agent-teams-ai/custody-keeper/tree/2fedc63a13c89b7d0d6d59c994278fd674e2c401) | `2fedc63a13c89b7d0d6d59c994278fd674e2c401` |

These pins identify the source reviewed for this design; they are not adoption
pins for product dependencies. Re-read the exact consumer-approved revisions
before implementing an adapter or changing a package dependency.

### Related open PRs checked for C0, 2026-12-09

The following PRs were inspected to avoid treating a branch, TEST fixture or
product-specific change as an already adopted neutral contract. These are
observed branch snapshots, not dependencies of this proposal.

| Owner | Open PR snapshot | Relevance and non-claim |
| --- | --- | --- |
| EF | [#81](https://github.com/agent-teams-ai/extension-foundation/pull/81), head `85f6afe76d4f1f81dc1d7d1c1a245ab01161f0f3` | One-file documentation rewrap/spelling correction in the delivery plan; no SPI or runtime semantic change. |
| Get Modular | [#278](https://github.com/agent-teams-ai/get-modular/pull/278), head `46dba32aca472686f230814d3dc48d76b7b3c3bc` | M3 build-stage isolation, native applicability and migration qualification. Its description explicitly says no public API or architecture change; it is not an artifact resolver or plugin dependency solver. |
| LMU | No open PRs returned by the repository query at this snapshot. | No new LMU candidate was inferred; reuse remains pinned to the reviewed mainline InvocationFacade/BoundInvocation seam. |
| Orchestrator | [#160](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/160), head `8424c4f739e615d3966d15f54333d10621950bc8`; [#85](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/85), head `07c13f00cc9f9a9ba554fb2d30ccf50a525ecd0e`; stacked Activity fixes [#98](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/98), [#100](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/100), [#101](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/101) | #160 is a TEST-only witness that an installed Manifest batch waits for its active PostgreSQL read before releasing resources; it does not prove prompt server cancellation. #85 and its stacked fixes concern product-owned sandbox Activity persistence, wire validation, authority snapshots and PostgreSQL release uncertainty. This is a distinct durable product Activity/receipt path, not GM's latest-state projection and not a generic plugin Observe bus. #85/#101 were not mergeable at the observed snapshot; #98/#100/#160 were mergeable. None is treated as merged/adopted here. |
| Agent Runtime | [#180](https://github.com/agent-teams-ai/agent-runtime/pull/180), head `0ad9087a43565d6ee776df7630b33bc5ba17eee5` | Curates Provider Access composition exports and packed-consumer contracts for pending SDK admission. Its description says runtime behavior is unchanged and SDK growth admission is not activated; it does not replace LMU invocation or Host authority. |
| Custody Keeper | [#1](https://github.com/agent-teams-ai/custody-keeper/pull/1), head `24333976f96193b3d89e9b937b997f1f53c08e61` | Bounded native TEST candidate; its description reports 88 fixture tests passed on the cited historical exact head. The PR remains open and non-mergeable, and its NATIVE-CONTRACT is draft/not frozen. It is not a released production API, Runtime adapter or general plugin sandbox. |
| UI Foundation / Frontend | No open PRs returned for either repository by the repository query at this snapshot. | No renderer or public UI contribution SPI was inferred from the absence of an open PR. |

The following exact current-main files were also re-read for the C0 boundary
check (blob identities are included so later source movement cannot be mistaken
for the reviewed interface):

| Owner | Exact source inspected | Observed contract / boundary |
| --- | --- | --- |
| LMU | [invocation port](https://github.com/agent-teams-ai/live-module-updates/blob/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b/src/features/update-operation/application/ports/invocation.ts), blob `98525b82f146f945dd8337c86beaf6d771aa41ac`; [root exports](https://github.com/agent-teams-ai/live-module-updates/blob/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b/src/index.ts), blob `1ca620c8be55de5482c0d21dbb876e653f7090d0`; [usage contract](https://github.com/agent-teams-ai/live-module-updates/blob/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b/docs/architecture/cooperative-operation-usage.md), blob `068deb225173fdef83b570c9560d52eeea487b73`; [package manifest](https://github.com/agent-teams-ai/live-module-updates/blob/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b/package.json), blob `cf6cfc07751eb547260c75dcd98b98c07c617596` | `InvocationFacade` is root-exported from the LMU package; `BoundInvocation` pins `generationId` and nested invocation. Outcomes remain `returned / failed / refused`; no generic pending state or caller-supplied authority token. The usage contract is a finite cooperative Promise-work profile; streams, detached tasks, hostile-code containment and restart recovery are not implied. The repository package is marked `private: true`, so this is a reusable internal package-root seam, not a separately published external SDK. |
| LMU headless/UI proposal | [Headless plugins and optional declarative UI](https://github.com/agent-teams-ai/live-module-updates/blob/bb9b2dcfeabee56707f1ebab4a708c1d094e1c8b/docs/architecture/headless-plugins-and-ui.md), blob `15edd5c633e4065b17d4fd29f50700db9c03ea65` | Owner-confirmed direction is reusable headless behavior with optional declarative/custom UI; Browser, Desktop and untrusted extensions are design targets. No UI DSL, renderer, framework, sandbox or live-update profile is selected by this proposal. Keep behavior, UI presentation, product composition and trust/transport as separate contracts and qualify each target independently. |
| Get Modular | [Core README](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/core/README.md), blob `f9a0e5a0ee83181934ece64b8e237583e3290fff`; [Assembly README](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/assembly/README.md), blob `24cf2372a17ebb5d951093e54eebe877310e59bf`; [Resources README](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/resources/README.md), blob `fe64843f0b6d1ca80744e52081ee563864e9108e` | Core owns inert deterministic composition; Assembly constructs prepared entries and leaves authorization/lifecycle/cleanup to Host; Resources provides cooperative trusted in-process cleanup, not physical termination or untrusted isolation. The current Core README marks its checkpoint `not-claimed`; these interfaces establish source boundaries, not release/runtime conformance. |
| Get Modular Observation | [README](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/observation/README.md), blob `cacbde89df85639a991a167f31fcc94233dc3390`; [root exports](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/observation/src/index.ts), blob `fd27d9d520010237c188c803d70d4129f9124974`; [package manifest](https://github.com/agent-teams-ai/get-modular/blob/7ff3706f2dcd8ecba903b088c2ff4012f05fb991/packages/observation/package.json), blob `7a879035ad27c602e560d638d9cce637ff551454` | The current source manifest declares `@get-modular/observation` 0.2.2 and a public npm publish target. Its contract is a one-writer, read-only-facet latest-state store with snapshots and Resources-scoped `watch`/`load`. It coalesces changes and is not a durable event log, audit trail, command bus or revocation channel. Reuse it for current-state projections, not as the implementation of every plugin Observe operation; verify the exact registry archive before consumer adoption. |
| Engineering Foundation | [Universal SDK guide](https://github.com/agent-teams-ai/engineering-foundation/blob/89a71d547d4e11f3f06f37ae44e3503b0906991e/docs/reference/universal-sdk.md), blob `d70d1d451af52045d1042a2461ce07ff7147c781` | Reuse Library / Service / Native authoring profiles, `sdk:check`, `sdk:pack`, isolated packed consumers and existing public-API/schema compatibility tooling. EF remains a development dependency, not a plugin runtime SDK. |
| Orchestrator | [Extension Points](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/architecture/extension-points.md), blob `72a3e7332a0242e1787dfb80b37ebac4c9bfe9f2`; [OD-043](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/open-decisions/OD-043-extension-lifecycle-catalog-and-hot-update.md), blob `b0f03b78d701afbcbb31eb57f2c3a1f213986e9a`; [ADR-0121](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/decisions/0121-first-server-manifest-summary-profile.md), blob `4223dcc70c8464f125135724e8feb282a0c18491`; [manifest API](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/packages/contexts/agent-context/src/features/sandbox-manifest/application/create-manifest-api.ts), blob `710d14eb57be84eac477a93dba10835df6b13cf7`; [authorization port](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/packages/contexts/agent-context/src/features/sandbox-manifest/application/ports/manifest-store.ts), blob `8097b434d19a8209ea0a528b1eae1b3eb2aec3e7` | Product extension points and contribution adapters remain feature-owned; the Host owns product grants, durable installation/head/attempt receipts, canonical state and effect-receiver fences. ADR-0121 accepts only the bounded first read-only manifest-summary profile and its one-active-Host/human-confirmation policies. OD-043 remains open for catalog governance, trust roots, isolation, drain, migration, rollback and recovery; neither source admits a general public SPI or production runtime by itself. |
| Agent Runtime | [README / architecture owner statement](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/README.md), blob `794dc52f70540c456aafc28d3b18bc621cc53e5a`; [Agent Runtime navigation/guardrails](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/AGENTS.md), blob `0dfa6173123842f7ea94dfe4774a00ae2fa08654`; [accepted ADR-0017](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/docs/decisions/0017-feature-module-production-scope-roles.md), blob `3ffda2e1560d0316c91d782c2b2e4292214cbf28`; [accepted ADR-0019](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/docs/decisions/0019-stable-filesystem-custody-feature-activation.md), blob `8c72d70f23c250ec9e43015f4901fa818ff5a240`; [FMS profile](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/architecture/feature-module-standard/candidate-profile.json), blob `e24062e5585ffb28a56356dc435b8bb965b4c0af`; Orchestrator [proposed ADR-0118](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/decisions/0118-full-foundation-capability-adoption.md), blob `a8d8aaec8ec29c412fb5f99606fd6399d814c80d` | Runtime owns provider execution, session/process custody, resume/reattach/recovery, technical permissions and physical termination within its qualified profiles. ADR-0017 historically left Filesystem Custody pending; accepted ADR-0019 now activates its FMS scope with portable public contracts and a separate composition entry. That activation concerns architecture governance: ADR-0019 explicitly changes no capability or security boundary and makes no new provider/platform qualification claim. Active FMS status therefore does not establish a general plugin sandbox or arbitrary third-party containment. ADR-0118 is proposed, not accepted; its ownership map is useful source evidence, not an additional product admission. Product Host and selected plugin executor retain their own effect/containment boundaries. |
| Custody Keeper | [Current main README](https://github.com/agent-teams-ai/custody-keeper/blob/2fedc63a13c89b7d0d6d59c994278fd674e2c401/README.md), blob `fe807f249e18d719554f2d143564d310fb0741d1`; [navigation](https://github.com/agent-teams-ai/custody-keeper/blob/2fedc63a13c89b7d0d6d59c994278fd674e2c401/AGENTS.md), blob `c3fbe0a86a7957aa3fd10be26a084f9c8bc4c163`; open native-owner [PR #1](https://github.com/agent-teams-ai/custody-keeper/pull/1), head `24333976f96193b3d89e9b937b997f1f53c08e61`; candidate [NATIVE-CONTRACT.md](https://github.com/agent-teams-ai/custody-keeper/blob/24333976f96193b3d89e9b937b997f1f53c08e61/NATIVE-CONTRACT.md), blob `4a8dbbfedae3ed10bcf753c9a400a2a0c3156e7a` | Custody Keeper is a first-party repository with public GitHub visibility; its current-main README remains `PREPARED_NOT_QUALIFIED`, and the open PR's NATIVE-CONTRACT is explicitly draft/not frozen. It provides bounded native TEST evidence and a distinct keeper/init/client ownership split, not a released production protocol, Runtime adapter, general plugin sandbox or evidence of arbitrary third-party isolation. The PR is open and its current mergeability is false; do not treat its branch or test evidence as adopted mainline behavior. |
| Frontend / UI owner | Orchestrator [OD-042](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/open-decisions/OD-042-frontend-extension-contribution-model.md), blob `18db9bd4b5dd89877a4e8d209fb9b5a03c414d4c`; Frontend [research plan](https://github.com/agent-teams-ai/agent-teams-frontend/blob/f23dab7b0a7c08d19ba19afb3fe67c885c522e80/docs/research/frontend-plan.md), blob `018dbbd41f19e5cc13513b9a9a5208ca631d4f3c` | UI contribution points, renderer, accessibility, localization, theme, layout, state continuity and Web/Desktop adapters remain Frontend-owned. OD-042 is open and the Frontend research plan is proposed: no framework, public UI SPI, sandbox tier or universal renderer is selected. Headless behavior remains independent of optional UI; Web and Desktop may share logical contracts but require separate capability qualification. |
| UI Foundation | [README](https://github.com/agent-teams-ai/ui-foundation/blob/b33fc9ce6f3fb1b6702119235e8dbd22a300683f/README.md), blob `da5bd0082ad5615262dfb781ed9abad1ac2836cc`; [vision](https://github.com/agent-teams-ai/ui-foundation/blob/b33fc9ce6f3fb1b6702119235e8dbd22a300683f/docs/architecture/vision.md), blob `f6fa151d65a799edbb0fe604e2e67c7c983c3649`; [research plan](https://github.com/agent-teams-ai/ui-foundation/blob/b33fc9ce6f3fb1b6702119235e8dbd22a300683f/docs/research/ui-foundation-plan.md), blob `173585050ad24d979edb463c2a2e455adbe89102` | Neutral interaction behavior, tokens and compatible renderer adapters are its domain. Current evidence is a private two-Host Combobox experiment, not a production package/API, selected renderer or arbitrary plugin sandbox. It explicitly reuses GM/EF/LMU and keeps product admission, grants, command/data custody and recovery with the Host. Reuse Frontend's source comparison rather than duplicate UI framework research. |

The refreshed source pins include subsequent LMU and Engineering Foundation
mainline updates relative to the initial handoff. The Orchestrator and Agent
Runtime rows add the actual product-owner boundary that a neutral foundation
cannot replace. Any future implementation must still re-check consumer package
exports and exact compatible release cohorts; README/source presence does not
prove an API is installed or adopted.

The later December 9 refresh supersedes LMU source snapshot
`fe13d54fd121ea8419965670045e187557c657ff` and Runtime snapshot
`7960ced3c4bd3d7d367ea42e311045c677c01ba4`. The LMU delta changes only its
competitive plan; the invocation/exports/usage/package blobs above remain the
same. Runtime's ADR-0019 changes the FMS adoption fact described above, without
adding an isolation guarantee. These are source observations, not consumer
dependency upgrades or rewrites of the older evidence.

### Product Host invocation is not the neutral SPI

The current Orchestrator architecture requires every contribution to pass
through a feature-owned inbound/outbound adapter into a private application
port. Plugin manifests, generic contribution records and Host SDK objects never
become domain/application contracts; the owning use case retains authorization,
authority scope, revision, policy and invariant checks. Plugin code is not
called inside a database transaction, and registration/discovery order cannot
choose business priority or conflict resolution. The proposed ADR-0118
ownership map assigns Orchestrator product grants, durable installation/head/
attempt receipts, state and effect-receiver fences to Orchestrator, while Agent
Runtime owns provider execution and physical custody. ADR-0118 remains proposed,
so preserve this as a reviewed ownership direction, not an accepted new product
implementation.

The first concrete Orchestrator path is deliberately narrower than a general
plugin host. Accepted ADR-0121 selects a read-only projection-builder contribution
over the existing Agent Context sandbox-manifest feature. Its reduced input is
exactly `name`, `workspace`, `agentProfileVersion`, `runPolicySnapshot`, optional
`roleKey` and `createdAt`; it excludes instruction/Work content references,
resolved source content, credentials and provider bindings. The input is capped
at 4,096 UTF-8 bytes and the plain-text output at 2,048 UTF-8 bytes; oversize or
malformed values refuse rather than truncate or repair. The selected deployment
profile has one authoritative Linux x64 Control Host with PostgreSQL
reconciliation, no overlapping replacement Host or automatic failover, and
action-bound human confirmation for activation, every new executable version
and widening. Confirmation binds the reviewed action, candidate, Target and
scope. Current authority is required at every protected action, including
invocation and final disclosure. The accepted profile does not admit a new
public wire schema, plugin runtime, grant ledger or broad extension API.

The existing `SandboxManifestApi.getManifest` captures/clones its request
context and input before awaiting, checks the feature-owned `ManifestAuthorization`
port, reads the canonical manifest, validates it and returns a detached value.
The proposed summary contribution is still a separate private TEST seam:
[`summary-candidate.ts`](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/packages/contexts/agent-context/tests/features/sandbox-manifest/summary-candidate.ts),
blob `985676fa180e0ee65edfb57dafaa2ae53acae8cc`, and
[`summary-authority-candidate.ts`](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/packages/contexts/agent-context/tests/features/sandbox-manifest/summary-authority-candidate.ts),
blob `164291ec611654aed3db14dc16716a5716037f20`, are test-only helpers. Their
[contract tests](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/packages/contexts/agent-context/tests/features/sandbox-manifest/summary-authority-contract.test.ts),
blob `719cdcbfac8317f97056eb87edf48a956a110bbe`, capture the original invocation,
receiver, Target, Target generation, authority identity/incarnation, principal,
actor, client, tenant, project, resource and action; compare the decision and
separate current-source observation; and withhold final disclosure on mismatch,
revocation, stale/expired evidence or unavailable authority. These synthetic
TEST values and clocks do not qualify production authentication, a real grant
source, human presence, atomic cross-owner disclosure, a public wire schema or
a production plugin runtime. Do not expose those TEST-only fields as a
universal InvocationContext. Instead keep the neutral facade small and let each
product Host bind its own trusted request/receiver facts, then revalidate
current authority at the actual effect or disclosure receiver.

OD-043 remains the controlling open decision for the product lifecycle. Its
required journey is verify/install, activate, obtain a useful authorized result,
retain coherent admitted A work while B serves new requests, disable/remove,
then restart and reconcile without resurrection or loss of owner data. Catalog
placement/governance, trust roots/revocation, runtime isolation, exact drain,
state migration, cleanup, rollback, offline behavior and public-SPI admission
remain unresolved there. The proposals in this EF document refine neutral
contracts; they do not silently resolve those product decisions. UI is a
separate Frontend-owned profile under [OD-042](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/open-decisions/OD-042-frontend-extension-contribution-model.md): feature-owned framework-neutral contribution ports, Host-owned rendering/accessibility/theme/lifecycle, and separate Browser/Desktop capability profiles. Its required two-independent-extension, denial, crash, version, rollback and accessibility proof remains open. Do not make EF own a renderer, import a UI framework into the neutral core or imply Electron/Node/filesystem authority from a UI contribution.

### Product Host integration cost is separate from the neutral contract cost

OD-043's [Orchestrator-dependent implementation cards](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/e53033ba354cb7d312a15e2d409695b46f641e01/docs/open-decisions/OD-043-extension-lifecycle-catalog-and-hot-update.md#orchestrator-dependent-implementation-cards)
estimate the product-owned integration beyond the shared EF/GM/LMU mechanisms.
These are conditional planning bands at confidence 3/10, not executed LOC or
release evidence:

| Product-owned slice | Production LOC | Test LOC | Responsibility |
| --- | ---: | ---: | --- |
| O2 invocation/lifetime mapping | 150–350 | 500–900 | Installed facade, generation affinity, nested/await work and original cleanup/debt |
| O3 authority/CAS/attempt receipts | 1,000–1,800 | 1,600–3,000 | Durable scoped heads, expected-revision mutation, receiver fences and same-attempt reconciliation |
| O4 installation/state custody | 900–1,600 | 1,400–2,400 | Durable artifact/contribution records, enablement, staged references, disable/remove and restart recovery |
| O5 EF/LMU mapping | 250–600 | 700–1,200 | Thin verified-closure to candidate/attempt adapter; no copied verifier or update engine |
| O6 role integration | 300–700 | 900–1,800 | Existing role transport, replica/version-skew and lost-reply recovery |
| O7 Browser/Desktop integration | 250–600 | 700–1,400 | Actual browser realm, selected native shell/OS, versioned IPC and stale/denied-call handling |
| O8 untrusted execution integration | 250–650 | 800–1,600 | Existing executor/broker boundary, denied file/network/IPC, quotas, crashes and observed physical stop |
| O9 operator readiness/recovery | 200–500 | 500–900 | Truthful desired/selected/useful/unknown/debt/retention status and authoritative resynchronization |
| **Conditional O2–O9 subtotal** | **3,300–6,800** | **7,100–13,200** | **45–90 engineer-days; confidence 3/10** |

This subtotal excludes the common F0–F7 foundation, generated/vendor/docs code,
missing upstream mechanisms, new role substrate, packaging/deployment,
shared IAM, frontend renderer and fleet rollout. It assumes the actual existing
role/executor/native substrates are available; if not, their owners must
separately identify and estimate the missing mechanisms. The earlier first
single-owner O3/O4 profile estimate of 1,400–2,400 production LOC and
2,200–4,000 test LOC is a different overlapping scope, not an extra amount to
add to this table. O5's product-side 250–600 LOC adapter also overlaps the EF
neutral model's 150–350 LOC thin Host adapter allowance; do not add those two
lines until the exact owning source files and responsibilities are mapped.

These product estimates are not part of the EF neutral dependency-resolver
estimate. The earlier EF whole-slice model was 1,000–1,900 production LOC and
1,750–3,050 TEST LOC with a reusable resolver, or 1,200–2,110 production LOC
and 2,150–3,650 TEST LOC for the conditional PubGrub-WASM option. The later
[planning allowance](plugin-delivery-plan.md#execution-lanes-remaining-cost-and-delivery)
was 830–1,610 production/integration and 1,730–3,140 TEST/fixture LOC, confidence
4/10 overall and 3/10 for C3. These are historical planning bands, not remaining
work or measured production cost. The selected private implementation and
continuous qualification are complete; delivered TEST source is counted
separately. Do not sum alternatives or call either estimate the total cost of
a production plugin platform.

| Repository / source | Existing responsibility | Reuse boundary / missing part |
| --- | --- | --- |
| EF `packages/core` | [README](https://github.com/agent-teams-ai/extension-foundation/blob/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71/packages/core/README.md), blob `c710db62cde41bf3c60f9e0f6555213ee4916da1`; [package manifest](https://github.com/agent-teams-ai/extension-foundation/blob/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71/packages/core/package.json), blob `095ddf8dbe58c28d54062cb23b9951830bfdb0b3`; [contribution contracts and limits](https://github.com/agent-teams-ai/extension-foundation/blob/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71/packages/core/src/features/contributions/contracts.ts), blob `da83cd3a9f6772df151cacdfe821192baa1e762f`; [inert metadata snapshot](https://github.com/agent-teams-ai/extension-foundation/blob/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71/packages/core/src/features/contributions/inert-metadata.ts), blob `b6cdf02685e8aed1adc8c9f4dd233c0529916f62`; [matcher](https://github.com/agent-teams-ai/extension-foundation/blob/6acc7bb5c34b21e5fbf28dd95d37c65b0261ce71/packages/core/src/features/contributions/match-contributions.ts), blob `b67d7f4de1c31ac58d40f2f4d8d8809f6bebcdbd` | Private `0.0.0` exact-revision inert carrier, typed owner predicates, required rejection and explicit optional omission; packed consumers prove two owner payload schemas. The current envelope has only `id`, `contract`, `revision`, `required` and `payload`; it does not encode Add/Observe/Decorate/Replace, extension-point identity, artifact resolution, installation or grants. Preserve ADR-0016; the proposed operation-aware v2 is a successor candidate, not an in-place mutation or released public SPI. |
| EF `packages/node-artifact` | OCI/ORAS/Cosign verification, captured immutable bytes, finite self-contained Node ESM evaluation | Trusted cooperative Node profile only; no hostile-code sandbox or product Host |
| GM Core | Capability IDs/revisions, required/optional/ordered-many slots, explicit provider binding, deterministic graph validation and immutable plan | Does not resolve OCI artifacts, install plugins, grant permissions or own product extension semantics |
| GM Assembly | Typed construction and prepared module entries | No discovery, readiness, lifecycle, replacement or durable authority |
| GM Resources | Cooperative in-process resource scopes and cleanup debt | Not physical termination and not untrusted-code isolation |
| LMU invocation/update operation | Stable invocation facade, generation selection, retained admitted work, publication receipts and retirement coordination | Reuse its qualified profile; do not add another facade, active-head store, generation counter or update engine |
| Engineering Foundation Universal SDK | Library / Service / Native development profiles, package checks, packed consumer and API compatibility tooling | Development dependency only; not plugin runtime, invocation protocol or business API |

The EF current contribution package was admitted by ADR-0016 as private pre-1.0
ordinary-library functionality with exact revision matching. The proposed SPI
envelope below is a **successor candidate**, not a silent change to that
accepted carrier or an additional public package. Keep the current carrier as
the existing internal compatibility primitive until the owner accepts and
qualifies the successor.

## 1.2 Candidate public contribution envelope (proposed, not exported)

The candidate envelope adds only the fields required to identify the target
extension point and the operation. It does not encode executable factories,
ordering authority, grants, product context or a global category enum.

```ts
type ExtensionOperation = "add" | "observe" | "decorate" | "replace";

type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

interface ContractReference {
  readonly id: string;
  readonly revision: number;
}

interface PluginContributionDescriptor<Payload extends JsonValue = JsonValue> {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly extensionPoint: ContractReference;
  readonly contract: ContractReference;
  readonly operation: ExtensionOperation;
  readonly required: boolean;
  readonly payload: Payload;
}
```

The payload remains owner-defined and is validated by the owning extension
point. The JSON Schema validates only its closed structural shape, identity
grammar, revision bounds and operation discriminator. Reuse the existing
`contributionLimits` and `snapshotMetadata` mechanism for the decoded inert
carrier: at most 64 contributions, 64 owner contracts, 2,048 metadata nodes,
depth 16, 65,536 text units and 128 identity units. The transport/decoder
must separately bound incoming encoded bytes before parsing; the candidate
schema deliberately does not pretend that JSON Schema's character-count
keywords are a UTF-8 byte-budget proof. Feed the existing snapshot/matcher only
trusted parsed JSON data, never candidate-created JavaScript objects: its
reflection rejects accessors and exotic prototypes, but Proxy traps themselves
are executable and cannot be contained by an in-process validator. Do not
create a second metadata walker or silently change these existing limits as
part of the envelope revision.
Required unknown contracts reject the candidate; optional unknown contracts
may be explicitly omitted under the existing ADR-0016 rule. Invalid known
payloads and malformed carriers never become optional omissions.

This candidate does not add `pluginVersion` or artifact digest to the
contribution's contract revision. Artifact SemVer, immutable artifact digest,
publisher identity, extension-point contract revision, contribution identity,
installation identity and runtime generation remain distinct.

The Host's admitted profile—not the plugin descriptor—binds Decorate order,
selects the Replace provider, resolves Add cardinality and authorizes Observe
subscriptions. A descriptor can request a supported operation; it cannot
grant itself the operation or decide which provider wins.

### Candidate examples

```json
{
  "schemaVersion": 2,
  "id": "acme/review/summary-action",
  "extensionPoint": { "id": "agent-teams/review/actions", "revision": 1 },
  "contract": { "id": "acme/review/action-contribution", "revision": 1 },
  "operation": "add",
  "required": true,
  "payload": { "actionId": "summarize", "label": "Summarize" }
}
```

The other operations use the same envelope but different owner-validated
payload contracts:

- **Observe:** event contract and allowed event types. Subscription scope,
  delivery budget and redaction policy are Host/owner decisions.
- **Decorate:** target operation contract and decorator payload. The Host
  supplies the one-shot `next` continuation and binds the explicit chain.
- **Replace:** replaceable slot contract and candidate implementation facts.
  The Host profile explicitly selects one candidate or the default.

### Candidate JSON Schema (draft, not published)

The machine-readable [candidate JSON Schema](../qualification/candidate-extension-contribution-v2.schema.json)
and [structural conformance vectors](../qualification/candidate-extension-contribution-v2.vectors.json)
are committed as review artifacts. Their URI, limits, revision and operation
semantics are not an accepted or released contract. The vectors qualify the
outer envelope only; owner-specific payload validation, compatibility,
trust/admission, grants, provider selection and execution require separate
owner-owned tests.

The schema validates the envelope only. The extension-point owner supplies
the payload schema and semantic validator. JSON Schema validation does not
establish publisher trust, artifact integrity, compatibility admission,
permission grants, or executable safety. The `required` flag is contribution-level
admission semantics: it does not declare the target slot's cardinality or
required/default status, select a provider, or authorize an operation. The
extension-point owner declares slot cardinality and default behavior separately.
If an optional Replace candidate is omitted, the Host retains an explicitly
selected compatible default/current provider or refuses when no valid provider
is selected; it never falls back to installation order. A future accepted schema release
must pin its canonical bytes, fixtures and compatibility policy through the
existing Engineering Foundation schema-release mechanisms.

The outer envelope has no executable-entrypoint, ambient-service, permission,
command or ordering-priority field. Because the neutral schema deliberately
leaves `payload` owner-defined, the owning extension-point schema and trusted
validator must reject any domain payload that attempts to smuggle executable
paths, ambient service lookup, product grants, arbitrary commands or implicit
priority. Executable entrypoints and loader bindings are separately verified
and admitted against the exact artifact digest.

### Executable candidate admission qualification

The [TEST adapter](../../tests/qualification/candidate-envelope.ts) and
[its tests](../../tests/qualification/candidate-envelope.test.ts) now execute
a complete bounded metadata path: encoded JSON array of descriptors → existing
EF inert snapshot → actual Ajv Draft 2020-12 schema → exact extension-point,
revision and supported-operation checks → existing EF payload matcher. Ajv is
an exact development dependency already present in the tooling lock; it does
not enter either production package. Both snapshot passes use the core package
entrypoint, without a second metadata walker or private source imports.

The fixture verifies all 12 committed structural vectors and all four operation
discriminators, required/optional contracts, cross-point contract separation,
duplicate identities including omitted entries, malformed/oversized data,
frozen payloads, captured Host definitions and refusal without a selected
prefix. It preserves declaration order; it does not claim runtime Add
ordering, a Decorate chain, provider selection or real module-loading evidence.
The existing verified-artifact suite owns actual evaluation witnesses.

EF #84 adds [two owner semantic cases](../../tests/qualification/candidate-envelope-semantics.test.ts)
for document-review and scheduler-quota payloads, including useful accepted
behavior and cross-owner/point rejection. Its
[packed author route](../../tests/qualification/artifact/author-host.ts)
compiles the author against the installed contract-only archive, signs the
actual emitted entry and declaration assets, and installs the separate
admission archive plus a schema predicate generated from the maintained
schema. The independent Host uses those installed exports after the adapter
producer is removed. Complete `c7add1a6` EF and actual Node 26/24 package
qualification passed; exact source/artifact identities and counters are in
the delivery plan. This private qualification does not admit the
candidate grammar as a stable public migration or put tooling in production.

The TEST Host omits an unsupported optional point/revision only after full
inert and structural validation. An unsupported operation on a known supported point revision
always refuses, even when optional. Those are explicit candidate Host policies,
not an accepted public SPI. Its 65,536-byte encoded limit is local transport
policy; the technical wrapper consumes part of the existing core metadata
budget, so this profile is deliberately conservative rather than a new v2
public limit.

Run `pnpm qualification:check` for the integrated route. It builds the core
package before strict qualification typechecking and the existing test glob,
so a clean checkout exercises the emitted public package. The focused route
is `pnpm --dir packages/core build`, `pnpm qualification:typecheck`, then
`node --test tests/qualification/candidate-envelope.test.ts`.

This suite proves admission only. The distinct LMU Observe, Decorate and Replace
runtime witnesses and the separately executed signed join are reported in the
[current checkpoint](plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09);
schema acceptance is never evidence of runtime operations executing successfully.

## 1.3 Configure is a preparation phase, not a fifth operation

The existing independent author qualification uses **Configure + Add**.
Preserve that authoring ergonomics, but keep Configure distinct from the four
extension operations.

Configure supplies owner-validated, inert configuration data for a contribution
or extension point. It is not a callback that runs during discovery, and it
does not grant capabilities or select a replacement provider.

The contract owner defines:

- the configuration schema/revision and defaults;
- whether configuration is per contribution, per installation, per tenant,
  or per Host scope;
- whether user/Host overrides are allowed;
- the exact merge or replacement semantics (never generic deep-merge by default);
- which fields are suggestions and which are Host-enforced constraints;
- validation, diagnostics, size limits and secret-reference handling.

Recommended precedence is owner defaults → plugin-declared suggestions →
explicit user/tenant configuration → final Host policy constraints. The owner
must define which stages are supported; a plugin cannot override mandatory Host
policy. Raw secrets are not placed in plugin metadata or configuration payloads;
configuration may carry only an opaque reference resolved by its existing
secret owner.

Before executable evaluation, the Host validates and snapshots the effective
configuration. Behavior-affecting configuration that participates in admission
or construction is bound to the selected candidate and its evidence. A change
that invalidates the admitted snapshot requires revalidation and the owning
Host's selected reconfiguration/generation policy; it is not silently mutated
under in-flight work.

The current EF `matchContributions` primitive validates inert contribution
payloads at exact contract revisions. The #79 Configure + Add fixture
demonstrates a useful bounded author path, but it does not yet establish a
general public configuration API, generic merge engine or production Host
policy. Do not promote its TEST metadata shape into the public SPI unchanged.

## 2. The four operations

### 2.1 Add — independent contributions

Use Add for a capability that naturally accepts several independent providers:
tools, skills, actions, validators, data sources or named UI contributions.

The owner-defined contract declares:

- extension-point ID and revision;
- contribution payload contract ID and revision;
- cardinality: zero-or-more, exactly-one, or bounded many;
- stable artifact-local contribution identity and its owning Host installation;
  the admitted identity is the Host-derived tuple
  `(installationId, artifactDigest, contributionId)`, not a plugin-supplied
  installation ID. This permits separate tenant/install scopes without
  cross-install collisions while keeping one contribution stable across a
  generation update of the same immutable artifact;
- whether duplicates are rejected by identity, semantic key or an owner rule;
- explicit order semantics where order affects behavior;
- per-contribution failure attribution and whether one failed contribution
  prevents the containing feature from starting.

**Order is not registration order, install time, catalog order or "latest wins".**
If order has meaning, the owner defines a deterministic ordering key or the
Host binds an explicit ordered list in the admitted profile. Equal/ambiguous
order is a conflict, not an invitation to use filesystem or discovery order.

Uninstall/update removes a contribution only through its owning installation
and generation. A contribution cannot unregister a sibling or mutate the
extension-point definition. For an Add-only extension point, explicit
removal is normally unnecessary during ordinary operation: the Host
publishes a new admitted generation without the removed contribution.

### 2.2 Observe — read-only observation

**Telemetry comparison:** OpenTelemetry's JavaScript `SpanProcessor` is a
useful precedent for lifecycle hooks, but not a drop-in plugin Observe bus.
Its `onStart`/`onEnd` callbacks are synchronous; the OpenTelemetry
specification explicitly says they should not block or throw. Its event
semantic conventions describe telemetry records, not durable subscription,
authorization or delivery guarantees. Therefore use OTel as an optional
telemetry adapter fed from the Host's bounded observation path, not as the
authority or delivery engine for plugin observers. See the
[JS SpanProcessor API](https://open-telemetry.github.io/opentelemetry-js/interfaces/_opentelemetry_sdk-trace-node.SpanProcessor.html),
[Trace SDK requirements](https://opentelemetry.io/docs/specs/otel/trace/sdk/)
and [event semantic conventions](https://opentelemetry.io/docs/specs/semconv/general/events/).

Observe is a read-only subscription to typed lifecycle or operation events.
It is not middleware, a veto hook, an authorization hook or a way to mutate
the object being observed.

**Do not confuse the proposed plugin Observe operation with Get Modular's
`@get-modular/observation` package.** GM Observation is a latest-state projection
mechanism: one writer owns a store, consumers receive read-only facets and
immutable snapshots, and named watch/load subscriptions are tied to a Resources
scope. Delivery occurs later, may coalesce several commits into one callback,
and is designed to follow current values. It is not an append-only event log,
an exactly-once occurrence stream, an audit/receipt store or an authorization
revocation channel. Use it for current-state/UI projections where that is the
intended semantic; use the actual durable event/receipt owner when every
occurrence, replay, ordering or audit evidence matters. A plugin Observe
contribution may adapt from such a projection, but must not silently inherit
stronger delivery guarantees than its source provides.

An observation contract defines:

- event schema/revision and the exact event boundary (accepted, started,
  returned, failed, refused, generation-published, retirement-completed);
- event identity, occurrence/sequence identity and correlation to the original
  operation/receipt;
- data minimization and redaction rules;
- delivery guarantee: best-effort, bounded at-least-once, or durable owner
  receipt. These are different profiles and must not be conflated;
- bounded queue, overflow/drop behavior, retry ownership and subscription
  lifetime;
- observer-failure policy and diagnostic attribution.

**First profile recommendation:** bounded asynchronous, best-effort observation
for non-authoritative telemetry and UI refresh. Observer dispatch must not be
awaited by, or participate in the success/failure decision of, the protected
operation. A slow or failed observer cannot veto, retry or change that result.
Within one subscription, accepted queue entries are delivered FIFO; there is no
global total order across subscriptions or processes. Each event carries its
owner-assigned occurrence/sequence identity so a consumer can detect gaps, but
a gap is not silently replayed in this best-effort profile. Queue overflow is
an explicit dropped-observation diagnostic. This is a control-flow guarantee,
not a claim that arbitrary same-realm JavaScript cannot consume the Host's event loop: the cooperative in-process profile still trusts
observer code not to block synchronously. If hard latency isolation or hostile
observer support is required, execute observers in a separately supervised
Worker/process profile and qualify its message, backpressure and termination
behavior. Security/audit/commercial receipts remain with the actual authority
or durable receipt owner; never use an observer callback as the audit record.

If a consumer needs to reject an operation before an effect, that is an
explicit owner-defined policy/authorization port evaluated by the Host, not
Observe. If it needs to change inputs or outputs, that is Decorate. Keeping
these separate prevents an observer from quietly becoming a global policy
engine.

Observers receive immutable, bounded event data, not live provider objects,
database handles, mutable context, secret material or a capability to invoke
arbitrary Host commands. Subscription cleanup is owned by the subscribing
generation and is coordinated through the existing resource/lifetime owner.

Admission at enqueue time does not authorize later delivery. Immediately before
disclosure, the Host rechecks the subscription's current scope, grant and
generation admission and applies the owner-defined redaction policy. Revoked
or disabled subscriptions discard queued entries with a bounded diagnostic;
they do not deliver a previously authorized snapshot after authority changes.
Closing admission and dropping a queue does not stop an already running
callback. Its settlement and resource release remain with the existing
lifetime owner; detached callback work is outside the finite cooperative
profile. Queue entries carry data and exact ownership identity, not a retained
raw provider or an executable continuation into a retired generation.
The source occurrence's generation and the selected subscription's generation
are separate identities. Each activation also has an exact subscription-instance
identity that is never reused after disable/re-enable, even if its public name
and generation are unchanged. Reuse a unique existing registration object/token;
no additional persistent identity store is required. Queued and already scheduled
undisclosed events bind that exact instance. A queued event is never silently
redirected to a successor subscription or callback.

The Host defines the event-production boundary and excludes observer delivery,
its causal descendants and its own drop/failure diagnostics from the same
observation path by default. Trusted origin classification prevents telemetry
from recursively producing telemetry; a plugin-supplied suppression flag is not
authority. A one-entry queue can perpetually schedule another event without
overflow, so queue capacity alone is insufficient. The selected finite-source
witness must reach an empty queue and zero observer workload. The
[OpenTelemetry supplementary guidance](https://opentelemetry.io/docs/specs/otel/self-observability-supplementary-guidelines/#avoiding-telemetry-induced-telemetry-loops)
describes this feedback risk; it is a non-normative precedent, not an adopted
runtime. The [Observe execution card](plugin-delivery-plan.md#c4-observe-card-independent-bounded-delivery)
defines the first witness's outer event boundary, FIFO/drop policy and exact
activation check.

For the finite cooperative profile, an observer delivery is a separate
admitted invocation, not a nested child of the protected call: LMU waits for
registered descendants when completing their parent. A fresh facade call
selects the current generation, so the trusted delivery adapter must match
the queued subscription identity against the Host's admitted registration and
its generation against `context.generationId` before calling the subscriber
or disclosing its payload. Repeat those checks and current disclosure authority
after any asynchronous preparation; the selected in-process receiver performs
its final check and payload handoff with no intervening await or untrusted
callback. A pre-dispatch head observation alone does not close that race. Reuse the public invocation
boundary; do not expose an internal expected-generation entry for this fixture.

Queue bounds and execution capacity are separate limits. The Host must define
an aggregate observer-work budget, including callbacks still running
on retained generations and any permitted descendants, against the execution owner's capacity reserved for
useful foreground work. Otherwise slow observers can consume the shared
`maxActiveWork` budget even though the protected call never awaits them.
Overload in this best-effort profile drops observation with a diagnostic;
it does not consume slots reserved for foreground work or start unbounded
delivery roots.
This is Host workload admission, not a second LMU work/retirement owner.

The existing [composed stream consumer](https://github.com/agent-teams-ai/live-module-updates/blob/eb961f38d2da67e6938cccc4c93b28fb54b66a11/tests/qualification/composed-document/src/features/document-runtime/application/use-cases/consume-document-stream.ts)
awaits each receiver and includes receiver failure in the stream outcome.
That backpressure contract is useful for streams, but cannot implement
independent Observe delivery just by renaming its receiver. The event boundary,
queue policy, disclosure permission and foreground budget remain explicit
private Host choices. LMU #56 now implements and exercises that chosen finite
profile; the [current status](#private-c6a-implementation-status) preserves the
separate source-gate and signed-integration obligations. Its callback contract
provides no nested port; it does not contain arbitrary captured JavaScript
closures or guarantee hard foreground latency in the same realm.

### 2.3 Decorate — ordered operation wrappers

Decorate wraps one named, typed operation of an extension point. It is useful
for validation, transformation, caching, instrumentation, policy-independent
enrichment or adapting a result. It is not a general monkey-patching facility.

The contract must specify:

- the exact operation ID/revision being decorated;
- typed input/output and error semantics;
- whether input/output transformation is permitted and its invariants;
- whether the decorator may short-circuit;
- deterministic composition order;
- cancellation and timeout propagation;
- whether reentrancy is permitted;
- how errors are attributed to the decorator or underlying implementation;
- resource ownership and whether a decorator may retain any result.

**Recommended first contract:** an explicit continuation `next` bound to the
same selected generation and operation. The continuation may be invoked at
most once. On a successful return it must be invoked exactly once unless the
owner permits a short-circuit result. A declared validation/error failure may
reject before calling `next`; it does not acquire product authorization
authority. When `next` is called, its returned
promise must be awaited/returned as part of the decorator's own completion;
detached `next` work is forbidden. A short-circuit result is permitted only
when the extension-point owner explicitly declares that short-circuiting is
part of the operation's semantics (for example, a cache that can prove the
result is semantically equivalent). A decorator cannot call `next` twice to
duplicate a side effect, keep `next` for later use, retry an unknown effect
under a new operation identity, or retain the old generation after its
admitted operation ends.

`next` means the remaining suffix of this same immutable chain. It is not
LMU's `BoundInvocation.invoke`: that continuation starts a nested semantic
operation and can re-enter the complete provider chain. Confusing the two
causes recursion or duplicate decoration. One-shot and closed-continuation
guards apply in every build, including production. If a decorator starts
`next` and throws or returns while downstream work is still pending, the chain
wrapper retains and joins that original Promise before its LMU-admitted
operation settles. Preserve declared errors, including output-validation
failure after awaited `next`; report an early successful return or forbidden
detach as a contract violation. Neither case releases the generation while
downstream work still runs. Do not add a second global work counter or cleanup
stack.

Successful cached, transformed and short-circuit outputs still pass the
Host's current authorization and original-request/scope disclosure checks.
A decorator cannot broaden the tenant, authenticated actor, requested resource
or output visibility. Cache keys/invalidation belong to the capability owner;
a cache hit is not permission to reveal data. Cancellation and declared domain
errors keep their original semantics rather than becoming implicit retries.

The owner chooses an explicit deterministic chain. Do not use arbitrary
numeric priority or install order as an implicit winner. A useful first policy
is an ordered list of bound decorator contribution IDs in the Host's admitted
profile. If before/after constraints are later needed, they form a separate
acyclic ordering relation with deterministic conflict diagnostics; they do not
change artifact dependency semantics.

The selected implementation is wrapped by the chain once per admitted
generation. For an explicit ordered chain [A, B], invocation enters A, then B,
then the base; results/errors unwind in reverse. A new generation gets a new
immutable chain. An in-flight call retains the old chain according to LMU's
admitted-work policy; it is never silently rebound halfway through execution.

### 2.4 Replace — explicit single-provider substitution

Replace selects an alternative implementation for an owner-defined
single-provider slot. It is not monkey-patching, class inheritance, direct
import of private implementation code or "last installed wins".

The extension-point owner defines:

- the stable slot/capability contract and supported revisions;
- whether a built-in/default provider exists;
- whether replacement is permitted at all;
- whether the slot is optional or required;
- any owner-specific invariants the replacement must preserve;
- whether the replacement may be supplied by an independent artifact;
- compatibility and migration requirements for state/resources.

The Host profile explicitly binds exactly one selected implementation (or
explicitly selects the default). If multiple replacement candidates are
installed, installation alone does not choose one. Ambiguous selection fails
before evaluation. A replacement cannot replace authorization, canonical
state, fencing, custody, safety invariants or the Host's own enforcement.

**Replacement is a new admitted generation, not mutation of the current
provider object.** The old implementation remains available to already admitted
work according to the selected LMU profile; new work selects the new generation
only after publication by the actual authority. If the selected execution
profile cannot safely retire the old implementation, the honest result is
restart-required or refusal, not claimed hot unload.

Failure or timeout after the selected provider starts an invocation does not
authorize retry against another provider or the default. Recover through the
capability's original operation/receipt contract. Selecting another provider
is an explicit admitted transition for subsequent work; it cannot rewrite
the identity or uncertain effect outcome of already-started work.

### 2.5 Cross-operation rules

| Concern | Add | Observe | Decorate | Replace |
| --- | --- | --- | --- | --- |
| Cardinality | Owner-defined many/single | Many observers | Ordered chain | Exactly one selected provider |
| Changes result | Contributes independent item | Never | Only within declared transform contract | Supplies base implementation |
| Owns product authorization | No | No | No; validation or an allowed short-circuit does not grant authority | No; Host authority still decides |
| Ordering | Explicit semantic order if needed | FIFO per subscription; no order across subscriptions | Explicit chain | Explicit selection |
| Failure | Attribute to contribution; owner policy decides isolation | Isolated; report dropped/failed observer | Operation failure with decorator attribution | Candidate admission/activation refusal, or invocation failure without implicit fallback |
| Runtime binding | Admitted contribution set | Generation-owned subscription | Immutable per-generation chain | Explicit per-generation provider binding |
| Removal | New generation omits contribution | Close subscription | New chain omits decorator | New generation selects other provider/default |

These operations can coexist on one extension point, but are separately
declared and separately validated. **Remove is not a fifth contribution
operation:** enable, disable, update, unregister and uninstall are Host-owned
lifecycle transitions coordinated with LMU and the relevant state/resource
owners. A plugin cannot remove a sibling or mutate the extension-point contract.
For example, a tool registry can Add tools
and Observe invocation events while one tool's execution operation has a
Decorate chain. A Replace-capable storage adapter is a different slot with
exactly one selected implementation. Do not force every contribution to
support every operation.

## 2.6 Required operation conformance matrix

The first conformance suite should use one small headless capability and
independently wired Host fixtures. It must distinguish the following outcomes;
a branch-coverage count is not a substitute for these semantic observations.

| Operation | Positive observations | Rejecting / failure observations |
| --- | --- | --- |
| Configure | Owner defaults and explicit Host/user configuration produce the documented effective snapshot; repeated identical inputs produce identical normalized output | Unknown required config revision, malformed/oversized payload, invalid precedence, Host policy weakening, changed snapshot after admission |
| Add | Two independent contributions are selected with deterministic declared order; bounded-many and singleton cardinalities behave as declared | Duplicate identity, duplicate semantic key, ambiguous singleton, required unknown contract, optional unknown contract omission, invalid known payload |
| Observe | Observer receives immutable redacted event with operation correlation and sequence; main invocation completes independently; observer load preserves the selected foreground budget | Slow/throwing observer cannot delay/veto/alter result; bounded queue overflow is visible; revoke/disable while queued prevents disclosure; a facade generation mismatch never redirects a stale subscription; closing admission does not claim an active callback stopped |
| Decorate | Explicit chain order is stable; typed input/output transform works; cancellation and typed errors propagate; opted-in short-circuit preserves original-request authorization | Double/late `next`; suffix accidentally re-enters full facade; early return/throw after `next` cannot release its generation; forbidden short-circuit, changed scope and stale cached disclosure |
| Replace | Host explicitly selects one compatible provider; default selection works; B serves new work after publication while admitted A work remains on A | Two ambiguous replacements, incompatible contract, unapproved slot, install-order variation, stale grant, failed preparation, old reference used for new work; failure/timeout never invokes default implicitly |

Cross-operation checks:

- A contribution may request an operation but cannot enable it on an extension
  point that does not declare it.
- Installing a plugin never selects it as the active Replace provider.
- Observe is not a policy veto, Decorate is not an authorization hook, and
  Replace cannot replace the Host's enforcement or canonical state.
- Each operation binds to the exact artifact, contribution, contract revision,
  installation and generation evidence required by its owning profile.
- Disable/removal affects only contributions owned by that installation and
  generation; the Host and LMU preserve original work/cleanup receipts.
- Discovery and descriptor validation evaluate zero candidate code.
- A failure in one observer or Add contribution is isolated or escalated
  according to the owner-defined failure policy; it does not silently erase
  unrelated contributions or installations.

## 3. Artifact dependency planning is not module composition

Keep at least these graphs distinct:

1. **Source/build dependency graph:** build-time imports, compiler and packaging
   inputs. It is not a runtime installation dependency.
2. **Artifact requirement graph:** which immutable plugin artifacts must be
   installed to satisfy the selected roots.
3. **Host/peer capability requirements:** what the Host or a selected provider
   must supply; this is not another artifact unless explicitly declared.
4. **Optional integration relations:** what can be absent with a documented
   degraded behavior.
5. **Co-install bundles:** UX convenience only; no functional dependency,
   authority inheritance or uninstall cascade.
6. **Extension relationships:** which public extension point a contribution
   targets and which operation (Add/Observe/Decorate/Replace) it uses.
7. **Get Modular composition graph:** capability/module slots and deterministic
   construction bindings, owned by GM.
8. **LMU/lifecycle relations:** drain, in-flight use, retirement, resource
   custody and state-migration sequencing, derived by their actual owners from
   current state. These are not all one static DAG.

Flattening these into a single `dependsOn` graph causes incorrect cascade,
permission inheritance, update impact and ordering. In particular, a bundle is
not a dependency; an optional provider's absence is not permission denial; and
a module capability edge does not install an artifact.

## 4. Recommended first dependency resolver

Do not build a package manager, registry, cache store, downloader, installer,
script runner or second module compiler. Reuse the accepted OCI/ORAS/Cosign
artifact path and the catalog authority already defined by EF's accepted ADRs.
The product Host (or its explicitly selected catalog/resolution adapter) owns
root selection and the canonical selected lock. EF supplies verified artifact
facts, version/contract metadata and immutable digest/provenance evidence; it
does not become the installation authority or own the Host's desired state.
The resolver consumes a bounded, authenticated metadata snapshot and returns
an immutable plan/lock. It does not install, evaluate or grant permissions.

### Inputs

- explicit root artifact requirements and target/Host scope;
- one immutable catalog metadata snapshot and its authority/revision;
- publisher/provenance and trust policy references;
- compatibility contract revisions and target runtime profile;
- Host/peer capability inventory;
- dependency constraints and explicit optional/bundle/extension relations;
- prior lock identity and Host revision, explicit update intent and the exact
  allowed-change set; artifacts outside that set remain pinned to their
  admitted digests;
- deterministic candidate preference policy and resource budgets.

### Output

A canonical, serializable resolution lock containing:

- lock schema revision and resolver policy revision;
- exact root selections and complete transitive artifact closure;
- publisher identity, artifact identity, immutable OCI digest and provenance
  reference for each selected artifact;
- selected contract/capability revisions and explicit peer bindings;
- explicit optional absence/degraded decisions;
- relation/edge provenance and source declaration coordinates;
- catalog snapshot/authority identity and input digest;
- prior lock identity, expected Host revision and the explicit affected set;
- deterministic plan digest and bounded diagnostics.

The runtime consumes this exact lock; it does not resolve `latest`, query a
registry, silently substitute a provider or reselect dependencies on startup.
A lock is a selection result, not an authorization grant. The Host still
validates current grants and receiver authority before effects.
The Host checks the expected revision when admitting the new lock; a stale
preview requires a new explicit plan. Expanding the allowed-change set is a
visible update choice, not a resolver side effect or a reason to silently
upgrade unrelated roots.

Determinism starts before solving: normalize root and dependency order,
define a total package-priority tie-break and pin the exact solver/policy
revision. Sorting the final lock alone cannot repair order-dependent choices.
Canonical diagnostics contain semantic causes, not elapsed time or incidental
trace order. A time-budget refusal is honest operational evidence, not a
claim that repeated interrupted runs must stop at the same search step.

### First supported solving semantics

- One selected version per plugin identity per Host installation scope.
- Required artifact dependencies resolve transitively to exact immutable
  digests.
- Host/peer capability requirements bind to explicit compatible Host/provider
  capabilities; they do not install a peer automatically.
- Optional integrations inspect only the explicitly selected artifact closure
  or Host capability inventory. They resolve to one compatible bound provider
  or explicit absence with declared degraded behavior; they never authorize
  another installation. An explicitly requested optional artifact becomes a
  normal required root for that plan.
- Bundles expand into explicit user-selected roots; membership does not create
  a functional edge.
- Extension relationships bind to a public owner-defined extension point and
  operation; they do not create private code imports.
- Reject cycles in required artifact closure, unsatisfied transitive ranges,
  unsupported specifiers, incompatible contracts and ambiguous providers.
- Do not let optionality suppress a known incompatible required contract or a
  denied grant.
- Bound candidate count, graph nodes/edges, metadata bytes, depth, diagnostics
  and elapsed work. Budget exhaustion is a distinct refusal and produces no
  partial install/activation.
- Preserve the exact resolution result. A later catalog update does not mutate
  an installed lock; updates create a new candidate lock and go through Host
  authority and LMU.

A range-satisfying solution can still contain a required-artifact cycle.
Validate the selected artifact closure separately from GM construction and
Decorate ordering. In the first candidate profile, a selected cycle yields
`unsupported-selected-cycle`, with the bounded cycle path and no lock; it is
not a proof that every alternative selection is unsatisfiable. Include a
case where the preferred version is cyclic and a lower version is acyclic.
Searching for that alternative is an additional solver capability requiring
explicit qualification, not a hidden second search loop. A backtracking range
solver and an acyclic artifact-installation profile are different guarantees.

For version ranges, use the maintained npm `semver` implementation for
parsing, validation, comparison and range operations. Do not write a SemVer
parser. The existing EF research already retains the greedy-failure diamond:
a newest-first greedy choice can fail although a lower compatible version
produces a valid transitive solution. The first resolver therefore needs
bounded backtracking/constraint propagation and explicit conflict explanations;
a "pick latest, then fail" strategy is insufficient if ranges are advertised.

Do not import the complete npm/pnpm/vlt installation pipeline merely because
the artifact resolver also uses versions. Those tools solve package-manager
problems such as package layout, peer contexts, hoisting, scripts, lockfiles
and filesystem reification. Our plugin planner selects signed OCI artifact
identities, product-owned peers, typed contribution contracts and explicit
Host bindings. Reuse a solver only if a focused spike proves that its public
API and dependency closure fit these semantics without importing its package
manager's installation authority.

### Candidate PubGrub-WASM adapter shape

The private experiment at
[`fixtures/pubgrub-wasm-spike`](../../fixtures/pubgrub-wasm-spike/README.md)
implements this shape with the real upstream engine. Its checked-in
[installed result](../../fixtures/pubgrub-wasm-spike/results/packed.json)
retains an earlier Node/Worker observation. The completed `c7add1a6` same-archive
Node/Chromium qualification and `9bc0ea48` signed continuous PostgreSQL proof
are recorded in the
[current checkpoint](plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09).
The numbered design is the completed private adapter's acceptance contract,
not an instruction to implement another solver.

The input is a closed admitted universe with an explicit selection window and
complete desired roots, including unchanged roots. Missing/truncated metadata
yields `input-incomplete` or a budget refusal, not unsatisfiable. An unsatisfiable result
is scoped to that universe. Partial updates retain prior exact pins outside
the explicit change set.

The neutral verified-artifact handle does not define plugin release/dependency
grammar itself. The private join binds that grammar to signed inert
`release.json` bytes and compares selected facts before evaluation. Reuse
`readAsset`/`copyContent`; do not add another verifier, trust unbound catalog
fields or re-resolve in the invocation path. The
[C3 execution card](plugin-delivery-plan.md#c3-execution-card-bounded-artifact-planning)
records completed integration and its reproducible acceptance. Solver WASM
belongs to the Host dependency; the self-contained Node plugin profile still
rejects `.wasm` companion assets.

The narrow implementation boundary is:

1. The Host supplies a bounded, authenticated metadata snapshot and explicit
   selected roots. No resolver network access or package installation occurs.
2. Select the explicit target variant. The TypeScript adapter uses the
   existing npm `semver` package to evaluate
   each declared npm-style range against the exact candidate versions in that
   snapshot. This preserves npm prerelease admission and range behavior before
   the solver sees any constraints.
3. Keep npm semantics in one place. After canonical candidate ordering, assign
   each version of one plugin a private snapshot-local integer rank. PubGrub's
   generic API supports `Ranges<u32>`; represent every npm-filtered finite set
   as exact singleton ranks. The provider maps those ranks to the original
   artifact records and dependency constraints. Ranks never cross the adapter
   or become durable version identities. This avoids a second SemVer parser
   and preserves npm prerelease behavior. Do not use the built-in three-part
   `SemanticVersion`, Rust `VersionReq` conversion or a floating helper branch.
   The upstream VersionReq-to-Ranges conversion explicitly warns that it is
   lossy. Decode conflict ranges back to original version/digest records for
   useful diagnostics; do not display internal ranks to an author.
4. PubGrub performs conflict learning/backtracking and returns either the
   complete selected set or a derivation tree. It receives no publisher keys,
   grants, product state, registry client or installer.
5. Map each selected rank to exactly one publisher/plugin/version/target-variant record
   and immutable digest in the original snapshot. A lock may pin an OCI index
   and its selected variant; Browser and Node builds are not duplicates merely
   because they share a release version. Within one selected target coordinate,
   reject duplicate SemVer precedence, including build-metadata-only variants,
   and conflicting digests. Never resolve these conflicts by arrival order.
6. The Host supplies explicit provider bindings; the solver does not choose
   authority or install peers. Filter candidates incompatible with fixed Host
   capabilities before solving, retaining their refusal reasons. For a peer
   supplied by an explicitly selected variable artifact provider, map its
   compatible candidate ranks into the same constraint problem, preserving
   peer relation provenance. The first profile requires that provider's artifact
   to be explicitly requested/pinned independently of the peer edge; a solver
   dependency edge must not install it transitively as a side effect. Conditional
   provider presence needs its own encoding proof or an unsupported refusal.
   If the selected adapter cannot express this,
   refuse the unsupported profile. Do not choose a version and merely reject
   it afterwards when a compatible lower version exists, or add an outer
   homemade backtracking loop. Optional absence adds no root; bundles expand
   only explicit intent. Product grants stay separate from compatibility and
   denial never silently selects an alternate provider.
7. Bound metadata and deterministic provider/solver-turn counts separately
   from elapsed time. PubGrub checks `DependencyProvider.should_cancel` before
   propagation in its outer loop; that is cooperative cancellation, not an
   instruction budget or a bound on one propagation step. Map its stop to
   `cancelled` or `budget-exhausted`, never unsatisfiable or a partial lock.
   A JavaScript timer on the same thread cannot interrupt synchronous WASM.
   A claimed hard deadline requires the existing execution owner's Worker or
   process boundary, observed termination, discarded late results and its
   own qualification. Do not invent another process supervisor for the solver.

This uses PubGrub's generic `DependencyProvider`, `should_cancel` hook and
conflict derivation without adopting pnpm's installer. The core Rust crate is small compared with
the pnpm resolver stack, has no registry/filesystem dependency in its solver
API, requires Rust 1.92+, and is MPL-2.0. Its pinned upstream CI currently
qualifies Linux, i686 and minimum-Rust builds, but **does not include a
`wasm32` target**. That upstream matrix alone establishes no WASM portability;
the later private build, installed Node record and hosted full Node/Chromium
step supply separate bounded evidence. Its built-in `SemanticVersion` is also not suitable for
npm prereleases; snapshot-local integer ranks plus finite singleton
`Ranges` avoid that lossy conversion. The separate
`semver-pubgrub` helper is also MPL-2.0 and currently declares a Git branch
dependency on PubGrub; do not consume that floating branch as-is. Either pin
an exact compatible revision or use the existing Rust `Ranges` API with the
TypeScript-normalized finite candidate sets. License obligations must be
reviewed before distributing a derived WASM artifact.

**Original conditional integration estimate:** 450–810
handwritten production LOC and 900–1,600 test LOC, including the Rust wrapper,
TypeScript metadata/lock adapter, WASM packaging and Node/Browser conformance.
Pre-build confidence was 3/10. The actual private Node build/measurements are
now recorded separately, as is the hosted Node/Chromium result; product-budget
qualification remains open.
This supersedes neither the existing 250–600 LOC reusable
adapter estimate nor authorizes a custom solver; it is a separate conditional
candidate budget.

That complete profile includes target/range normalization, prior-lock pins,
affected-set validation, Worker/deadline integration, canonical lock and
bounded diagnostic mapping. The estimate assumes reuse of the selected
execution owner; creating a new Worker pool or supervisor is excluded. Allow
1–2 engineer-days for the bounded feasibility spike, then 4–7 for adapter,
Node/Browser qualification and review fixes if the spike passes. These are
planning ranges for one experienced engineer, not a delivery commitment.

### Resolver compatibility spike and stop rule

The spike is a private TEST package used as a Host planner dependency, not a
production package admission or second roadmap. The local compiler/packer is
ordinary qualification tooling; resolution itself receives a fixed bounded
snapshot and has no network, script execution, filesystem reification or
lockfile-writing authority. Do not widen the plugin executable profile to
load the planner's WASM asset.

The same input corpus must be run against PubGrub compiled to WASM and compared
with independently stated expected locks/refusals. pnpm can separately serve
as a package-manager behavior/reference comparison, but is not the oracle:
its multiple installed versions and peer contexts can satisfy a graph that
is unsatisfiable under our one-version-per-plugin rule. Yarn Core
is excluded from solver qualification because its source fails the
greedy-failure requirement:

1. one direct exact dependency and one transitive range dependency;
2. the greedy-failure diamond (newest candidate fails, lower candidate solves);
3. an unsatisfiable diamond with a useful causal explanation;
4. one Host/peer capability requirement that must not install an artifact;
5. one optional capability absent, and one present-but-denied case;
6. a bundle-only relationship that creates no functional dependency;
7. one extension relationship that binds a public extension point but creates
   no dependency on the target's private implementation;
8. a cycle, a preferred cyclic/lower acyclic version pair, duplicate provider,
   unsupported range, cooperative budget stop and separately enforced deadline;
9. input permutation and repeated run produce byte-identical canonical locks;
10. a post-plan catalog change does not mutate the original lock or cause a
    runtime registry lookup;
11. an update preserves the prior exact digests outside its explicit affected
    set; optional absence installs nothing; a stale Host revision refuses;
12. two qualified target builds of one release remain distinct, while a
    conflicting digest within one target coordinate refuses;
13. the highest artifact version needs an unavailable Host API, while a lower
    version fits the fixed inventory; the compatible version must remain
    selectable rather than becoming a false post-check failure;
14. a variable peer provider is explicitly selected, and the solver preserves
    its correlated contract constraints without installing another provider;
15. unchanged roots retain transitive constraints during partial updates;
    incomplete metadata and verified-asset/catalog mismatch refuse distinctly.

**Pass condition:** the engine's supported public API can produce the required
candidate set and conflict outcome from the authenticated snapshot without
importing package installation, filesystem reification, network discovery,
script execution or mutable global project state into the product runtime.
The adapter must map the solver's output to our own immutable lock; solver
internal types never cross the boundary.

**Stop rule:** if the selected reusable candidate passes all discriminators with an acceptable
dependency closure and operational footprint, select that engine behind a
private adapter and do not implement another solver. If it fails, record the
exact failed discriminators, package closure and measured adapter cost, then
evaluate a concrete supported alternative. A failed spike does not authorize
a custom solver; that remains an explicit owner decision, not an instruction
to research every possible engine indefinitely.

### Solver options and recommendation

| Option | Reuse / cost | Complexity /10 | Expected reliability /10 | Confidence /10 | Verdict |
| --- | --- | ---: | ---: | ---: | --- |
| `semver` alone | Reuse mature parsing, validation, comparison and range operations; it is not a dependency solver | 2 | 9 | 9 | **Required range library, not a resolution engine** |
| `@yarnpkg/core` Resolver | Public custom Resolver API; the inspected Project path selects the first candidate rather than solving a global single-version range constraint | 4 | 7 | 9 | **Disqualified as the required transitive range solver**; possible metadata/lockfile reference only |
| `@pnpm/resolve-dependencies` | pnpm dependency/peer/lockfile stack with package-manager coupling | 6 | 8 | 6 | Reference benchmark only; do not embed without a narrow proven boundary |
| npm Arborist / vlt graph | Mature npm package-tree and filesystem reification models | 7 | 8 | 8 | Wrong abstraction for OCI artifacts and product-owned peers |
| PubGrub (Rust) | Generic DependencyProvider, real backtracking, conflict derivation tree | 6 | 8 | 4 | **Qualified private WASM candidate:** same-archive Node/Chromium and complete EF gates passed; exact retained archive also passed the signed continuous lifecycle. Product footprint fit and production admission remain separate |
| Host-owned TypeScript backtracking | Can fit the finite metadata model, but creates a new solver and conflict-explanation surface | 8 | 5 | 2 | Not approved; requires measured failure of the selected reusable candidate, review of a concrete supported alternative and explicit owner admission of the cost |

These are the original ordinal engineering judgments for this specific
OCI/Host resolver fit, not benchmark results or general product quality scores.
The pinned upstream CI did not qualify `wasm32`; the private package now adds
actual locked build and same-archive installed Node/Chromium evidence. Those
measurements do not establish a
product's startup/memory/deadline fit. The TypeScript fallback remains an
unapproved alternative, not an implementation recommendation.

### Dependency planner estimate

The implementation checkpoint now measures 130 nonblank Rust wrapper lines,
426 nonblank TypeScript implementation/types lines and 594 nonblank TypeScript
corpus/build/consumer/Worker lines in the private experiment. These include
comments and exclude generated/vendor/docs/lock inputs. The package calls the
upstream solver; these counts are not a handwritten algorithm or a full
production integration estimate. The table below retains the original
conditional allowance and must not be added to those measured source counts.

The maintained EF plan preserves the original incremental estimate below. It
assumes a reusable resolution mechanism is selected or an existing exact
resolver is extended through a narrow adapter. It excludes OCI/ORAS/Cosign,
catalog authority, GM composition, LMU lifecycle and product installation UX.

| Component | Production LOC | Test LOC |
| --- | ---: | ---: |
| Artifact metadata normalization, validation and bounded snapshot adapter | 80–160 | 150–250 |
| Reusable resolver integration and relation mapping | 80–220 | 150–300 |
| Canonical immutable lock, digest and reproducible ordering | 50–100 | 100–180 |
| Conflict/impact diagnostics and bounded refusal mapping | 40–120 | 100–200 |
| **Baseline adapter estimate** | **250–600** | **500–1,000** |

This matches the existing [plugin-delivery estimate](plugin-delivery-plan.md#plugin-dependency-and-non-fork-extension-composition--owner-discussion-2026-11-30).
Confidence is 5/10 for the reusable-resolver adapter and 3/10 for the
conditional PubGrub-WASM adapter until the pinned PubGrub build, packed
Node/Browser consumers, catalog metadata and OD-001/OD-002 authority inputs
are qualified together.

If PubGrub-WASM fails its feasibility gate, return with measured portability,
footprint, startup, licensing and conformance evidence. A bounded Host-owned
TypeScript backtracking solver requires a separate explicit owner decision and
fresh estimate after real candidate-count, dependency-depth and conflict
benchmarks. Do not use the earlier 710–1,180 LOC estimate as approved scope.

### Required resolver conformance

1. Direct and transitive exact-version resolution.
2. Compatible lower-version solution when the highest candidate creates a
   transitive conflict (greedy-failure diamond).
3. Unsatisfiable diamond with a bounded actionable causal explanation. A
   PubGrub derivation tree does not promise a minimal unsatisfiable core; do
   not add a separate minimizer to make that unsupported claim.
4. Cycle, missing required artifact, missing peer, optional absence and
   optional denial distinguished.
5. Multiple candidate providers rejected unless the Host profile binds one.
6. Bundle-only membership causes no dependency or uninstall cascade.
7. Permission requests do not propagate across dependency edges.
8. Catalog snapshot changes after planning do not mutate the existing lock.
9. Input permutation yields byte-identical canonical locks and diagnostics.
10. Candidate/node/edge/depth/byte/time budgets fail closed with no partial
    installation or executable evaluation.
11. Update impact reports required dependents and preserves unrelated roots.
12. Runtime consumes the lock without a registry lookup or re-resolution.

## 5. Invocation SPI: stable facade, generation-bound execution

The public invocation boundary is a semantic capability contract, not a
container, global PluginContext or mandatory RPC protocol. The following
illustrative types describe the semantic shape only; the actual reusable
generation-bound facade and outcome model should be taken from LMU's package-root-
exported invocation types (currently in a repository package marked private)
and adapted at the Host boundary, not reimplemented in EF. That source seam is
not an independently published external SDK or a stable public plugin SPI.

### Three distinct surfaces

1. **Semantic author contract:** typed capability inputs, outputs, domain
   errors, compatibility revision and effect semantics. Its pure implementation
   profile contains no GM, EF, Host, React, Electron, Node, provider SDK or
   internal product-domain types. The separate EF declaration profile consumes
   the canonical core carrier. An optional narrow GM descriptor profile may
   import `defineContract` and these owner types; that does not admit Host,
   Effect or resource handles into the semantic root.
2. **Stable Host facade:** the consumer-facing operation handle retained by
   callers. It resolves the current admitted generation through the actual
   Host authority and delegates to the selected implementation.
3. **Generation-bound implementation:** the selected provider plus its
   immutable Decorate chain, bound to the exact generation and lifetime. An
   in-flight operation remains attached to its admitted generation under LMU's
   selected policy.

The facade is not itself a grant or authority token. The Host performs
authorization at the receiver that owns the protected effect. The plugin gets
only narrow, typed capability ports it was admitted to use. No ambient
service lookup, direct database connection, raw secret or generic command
dispatcher is exposed.

In the selected Review profile, the GM capability descriptor and LMU facade
describe different shapes and own different identities/revisions. The Host explicitly relates them to
the admitted EF/artifact profile; matching a provider and caller inside GM is
not sufficient if both silently moved outside that profile. Check the actual
selected descriptor at the start of graph preparation, before native resource
acquisition and evaluation. The separate incompatible LMU facade refuses before
preparation begins. Do not derive the facade's
revision from GM or the payload schema merely because fixture numbers match.
The [current authoring research](../research/plugin-author-contracts-and-independent-development.md)
records the strict dependency and mapping falsifiers and the standalone kit
route. These profiles preserve the existing public admission and owner gates.

The new signed fixture binds this route to actual verified exports and the
installed private planner before evaluation. Its initial Decorate point admits
only the stated finite data commands, preserves the original request and
rechecks current disclosure authority after awaited downstream work. A stream
command with local callbacks is refused explicitly before authored code; it is
not accidentally passed through `structuredClone`, nor treated as a generic
wire payload. Observe delivery bypasses the protected Decorate point and uses
its own LMU root. The new signed campaign passed 24 cases and two rejecting
controls at `56336221`, with the actual authored observer Promise retained by
LMU. The final `9bc0ea48` native campaign repeated that signed qualification
and passed the same-artifact PostgreSQL lifecycle; resulting main also passed.

### Cross-operation binding order

For a callable point supporting these operations, the Host first admits the
complete declaration/configuration set, explicitly selects its default or
Replace provider, then freezes the ordered Decorate chain around that provider.
Observe refers to the owner-defined outer boundary; internal wrapper/provider
events are separate schemas, not automatically public events. Add retains its
own collection/cardinality/aggregation semantics and does not implicitly join
the call chain. This order is a per-point/generation construction rule, not a
new global dispatcher or mandatory lifecycle for all contributions.

### Invocation context

Only include fields that are needed by the selected boundary. LMU's current
qualified `BoundInvocation` carries the immutable `generationId` and a
generation-bound nested `invoke` continuation; it deliberately does not grow
a generic caller context, tenant bag or cancellation signal. The Host/feature
owner may bind correlation, caller/tenant scope, installation/contribution
identity and contract revision in its own narrow adapter when required. These
are correlation and contract facts, not proof of permission. Current grants
and authoritative scope are resolved by the Host/receiver; do not pass a
caller-controlled `authorized: true` or a bearer-like grant object to plugin
code. Cancellation is a separate owner-defined port, not an implicit field on
every invocation.

The current LMU implementation is deliberately narrower than a universal
plugin-event or streaming API. Its admitted work is finite cooperative
Promise-based work. Nested descendants registered through the supplied
BoundInvocation are retained in the parent operation's aggregate completion;
the continuation closes when that provider's own Promise settles. A returned
iterator, callback scheduled for later, detached task or event subscription is
not implicitly owned by the Promise that created it. A generation-owned
subscription may start a fresh facade invocation for each event, but its
subscription, callback and disposal path need their own bounded lifetime and
native evidence. If a real plugin needs a stream, define a separate typed
stream contract with its own cursor, buffering/backpressure, cancellation,
gap/replay and terminal-receipt semantics; do not widen BoundInvocation or
claim that the current LMU profile already supports it.

Decorator `next` remains a local suffix continuation, as specified in
[Decorate](#23-decorate--ordered-operation-wrappers); it must not be implemented
by recursively calling the generation's nested invocation entry.

The capability owner defines idempotency semantics for each operation.
Read-only operations may be naturally repeatable; a mutation needs an explicit
idempotency key/receipt policy if retries are supported. A timeout, caller
disconnect or missing response is not proof that the effect did not commit.
An unknown effect outcome belongs to the capability's durable receipt/result
contract, not a new generic `InvocationOutcome` status. Reconcile it with the
same original operation identity; never blind-retry under a new ID.

**Process-plugin comparison:** HashiCorp `go-plugin` separates its own
handshake protocol version from the application's protocol version, then
selects a named transport such as gRPC or net/rpc. Its documentation explicitly
states that the magic-cookie handshake is a UX check, not a security measure.
This is a useful precedent for keeping transport protocol evolution separate
from capability contract revision, but not a reason to require RPC for
same-process TypeScript calls. Our process adapter must bind the verified
artifact and authenticated Host channel independently of any handshake string.
See [go-plugin internals](https://github.com/hashicorp/go-plugin/blob/main/docs/internals.md)
and [non-Go plugin protocol](https://github.com/hashicorp/go-plugin/blob/main/docs/guide-plugin-write-non-go.md).

### Errors and cancellation

Preserve LMU's current invocation result algebra rather than inventing another
one: `returned` with the typed result and generation ID; `failed` with the
execution cause and generation ID; or `refused` with a bounded refusal reason
(and cause for authority-unavailable). Refusal reasons already distinguish
no-current-generation, generation-unavailable/changed, admission-closed,
continuation-closed, work-capacity and boundary-closed.

Keep other state machines separate:

- side-effect commit/rejection/unknown belongs to the capability's durable
  operation receipt or typed result;
- cleanup `not-started/pending/settled/failed`, original cleanup versus retry,
  and cleanup debt belong to the native resource/lifetime owner;
- physical termination belongs to the runtime/process owner.

Do not collapse business errors into infrastructure failures. Do not make
all capability calls RPC-shaped: ordinary same-realm TypeScript calls remain
ordinary typed calls. At a process/Worker/browser/desktop boundary, the
transport adapter defines bounded framing, schema validation, authentication,
correlation, deadlines, cancellation, backpressure and terminal receipts.

Request cancellation, admission closure, invocation settlement, effect
settlement and physical termination are different facts. A signal is
cooperative. Only the selected execution owner can prove a process/realm was
actually stopped. Resource cleanup is not automatically physical release.

### Evidence to reuse from Get Modular and LMU

- Get Modular Core owns pure declarations, stable capability IDs/revisions,
  explicit required/optional/many bindings, deterministic graph validation
  and immutable composition plans. Assembly is an optional construction layer;
  it does not own discovery, permissions, readiness, lifecycle, retry or hot
  replacement.
- Get Modular Resources owns cooperative cleanup scopes for trusted in-process
  modules. The Host decides when they close and reports cleanup debt; a completed
  callback is not proof of physical release. Untrusted code must run in a
  runtime the Host can terminate.
- LMU already provides a stable invocation facade and generation-bound
  continuation. Its qualified implementation reads the canonical head and
  reserves work without an intervening callback/await, refuses reused generation
  identities and bounded-capacity overflow, and retains nested child work in
  the parent's aggregate completion. Closing seals admission, drains admitted
  work, then calls the original native cleanup owner; retry is a distinct
  attempt allowed only after the original native result actually settles.
  Forgetting a generation requires sealed admission, zero pending work and
  complete cleanup. Reuse this implementation and extend only a demonstrated
  missing contract. Do not create a second facade, invocation counter, lease
  system, cleanup stack or active-head authority in EF.

## 6. Universal SDK: what to reuse and what not to confuse

Engineering Foundation's Universal SDK is a **development and delivery
standard**, not a runtime plugin SDK or universal plugin invocation protocol.
It intentionally supports three independent profiles:

- Library: authored TypeScript API and package, compiled declarations,
  explicit ESM exports, `sdk:check`, `sdk:pack` and an isolated packed consumer.
- Service: consumer-owned service IDL, pinned existing generators, generated
  output drift comparison and actual cross-language service calls.
- Native: native owner's real library/ABI and selected upstream binding
  generator, followed by installed native consumer tests.

The shared `compareGeneratedSdkDirectories` helper observes generated output;
it does not generate clients, prove wire compatibility, authorize a release or
create a runtime plugin contract. Foundation's public API compatibility and
Protobuf/JSON Schema evolution mechanisms are valuable for SPI release
qualification. Reuse them rather than creating a second API-diff tool,
schema-release authority or generator. The plugin SPI itself still needs its
own semantic contract, independent implementation and conformance tests.

**Available versus adopted tooling:** the reviewed Engineering Foundation
source is 4.2.3 and its guide's install example names 4.2.2; this repository
actually pins 4.0.3. `compareGeneratedSdkDirectories` was added in 4.2.0, so
its presence in the current guide does not make it available in the adopted
4.0.3 toolchain. This increment uses the existing build, strict typecheck and
packed-consumer route without a Foundation upgrade. A later Service/Native
generator comparison must use its owning managed upgrade and qualified
artifact. The guide, source version and installed package are separate facts.

For an ordinary TypeScript plugin contract, prefer a normal library package
with independent public exports and packed-consumer proof. Introduce a Service
profile only when an actual process/language boundary needs a wire schema.
Do not introduce a universal IDL or mandatory RPC for in-process consumers.

## 7. Research-derived constraints and source ledger

**Additional source inspection, 2026-12-09:** the pinned
[Koa composer](https://github.com/koajs/compose/blob/9a2a426b32c614835b812ecb8de5af06c6c87f6f/index.js)
illustrates Promise suffix composition, but selects its slim implementation
in production without the development double-next/early-return guards. It is
not sufficient evidence for this contract's unconditional continuation and
lifetime promises. A small private chain adapter is justified; importing an
HTTP middleware framework or another lifecycle coordinator is not.
The [Foundation generated-SDK reference](https://github.com/agent-teams-ai/engineering-foundation/blob/89a71d547d4e11f3f06f37ae44e3503b0906991e/docs/reference/sdk-generation.md)
and [package manifest](https://github.com/agent-teams-ai/engineering-foundation/blob/89a71d547d4e11f3f06f37ae44e3503b0906991e/packages/engineering-foundation/package.json)
support the available/adopted tooling distinction in section 6.

### Bounded planning models, 2026-12-09

These small independent models were executed for this plan review, not added
as another production runtime or qualification framework. The sources below
retain the exact reasoning experiment after its temporary directory is gone.
They are not a solver, installed plugin, LMU integration or native resource
proof. Both passed strict TypeScript 7.0.2 and executed on Node 24.22.3;
the dependency model used the existing installed npm-semver 7.8.5 bytes.

**Reproduction:** use an EF checkout directory named `extension-foundation`.
Create a separate sibling directory, for example `plugin-plan-models`, containing
`package.json` with `{"private":true,"type":"module"}`. Save the following blocks as
`candidate-model.ts` and `observe-contract-discriminators.ts`. The dependency
model deliberately locates the recorded installed semver bytes relative to that
checkout and checks their version; if unavailable, report the prerequisite
instead of downloading a floating package.

From that disposable directory, use the actual qualified Node and the
checkout's TS 7.0.2 compiler:

```sh
../extension-foundation/node_modules/.bin/tsc --noEmit --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --noImplicitOverride --noFallthroughCasesInSwitch --verbatimModuleSyntax --target ES2024 --lib ES2024 --module ESNext --moduleResolution Bundler --types node --typeRoots ../extension-foundation/node_modules/@types candidate-model.ts observe-contract-discriminators.ts
node candidate-model.ts
node --input-type=module -e 'import("./observe-contract-discriminators.ts").then(m => console.log(JSON.stringify(m.runObserveContractDiscriminators(), null, 2)))'
```

The first model reports `postSelection.accepted=false` and exactly
`fixedHostPruning.candidates=["1.0.0"]`, four explicit range cases and zero
precedence difference between target-named build metadata variants. Target
identity must therefore remain separate from SemVer precedence.

```ts
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

// A bounded counterexample, not a dependency solver or a WASM build.
// Use existing installed bytes without installing or changing any dependency.
const require = createRequire(import.meta.url);
const packageRoot = "../extension-foundation/node_modules/.pnpm/semver@7.8.5/node_modules/semver";
const semver: unknown = require(packageRoot);
const manifest: unknown = require(`${packageRoot}/package.json`);
assert.ok(typeof semver === "object" && semver !== null);
assert.ok(typeof manifest === "object" && manifest !== null && "version" in manifest);
assert.equal(manifest.version, "7.8.5");

function satisfies(version: string, range: string): boolean {
  assert.ok(typeof semver === "object" && semver !== null && "satisfies" in semver);
  assert.ok(typeof semver.satisfies === "function");
  const value: unknown = Reflect.apply(semver.satisfies, undefined, [version, range]);
  assert.equal(typeof value, "boolean");
  return value === true;
}

function compare(a: string, b: string): number {
  assert.ok(typeof semver === "object" && semver !== null && "compare" in semver);
  assert.ok(typeof semver.compare === "function");
  const value: unknown = Reflect.apply(semver.compare, undefined, [a, b]);
  assert.ok(typeof value === "number");
  return value;
}

const fixedHostApi = "1.5.0";
const versions = [
  { version: "1.0.0", requiredHostApi: "^1.0.0" },
  { version: "2.0.0", requiredHostApi: "^2.0.0" },
];
const artifactCandidates = versions
  .filter((candidate) => satisfies(candidate.version, "*"))
  .sort((a, b) => compare(b.version, a.version));
assert.deepEqual(artifactCandidates.map((candidate) => candidate.version), ["2.0.0", "1.0.0"]);
const preferred = artifactCandidates[0];
assert.ok(preferred !== undefined);
const postSelectionAccepted = satisfies(fixedHostApi, preferred.requiredHostApi);
const compatibleCandidates = artifactCandidates.filter((candidate) => satisfies(fixedHostApi, candidate.requiredHostApi));
assert.equal(postSelectionAccepted, false);
assert.deepEqual(compatibleCandidates.map((candidate) => candidate.version), ["1.0.0"]);

const semanticVectors = [
  { version: "1.3.0-beta.1", range: "^1.2.3", expected: false },
  { version: "1.2.4", range: "^1.2.3", expected: true },
  { version: "1.3.0-beta.2", range: ">=1.3.0-beta.1 <2.0.0", expected: true },
  { version: "1.4.0-beta.1", range: ">=1.3.0-beta.1 <2.0.0", expected: false },
];
for (const vector of semanticVectors) assert.equal(satisfies(vector.version, vector.range), vector.expected);
assert.equal(compare("1.0.0+node", "1.0.0+browser"), 0);

const report = {
  scope: "npm-semver candidate eligibility counterexample only; no resolver, WASM build, runtime admission or product qualification",
  runtime: process.version,
  semverVersion: manifest.version,
  fixedHostApi,
  artifactCandidates,
  postSelection: { chosen: preferred.version, accepted: postSelectionAccepted },
  fixedHostPruning: { candidates: compatibleCandidates.map((candidate) => candidate.version), expected: ["1.0.0"] },
  semanticVectors,
  buildMetadataPrecedenceCompare: compare("1.0.0+node", "1.0.0+browser"),
  status: "passed",
};
writeFileSync(new URL("./result.json", import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
```

The second model limits its own loop to 64 steps so the bad policy cannot run
forever. Without origin filtering it observes 64 callbacks, maximum queue one,
zero drops and one pending event; with filtering it settles after one callback.
The stale-activation comparison accepts under name/generation alone and
refuses under exact activation identity. These expected outcomes expose the
contract gaps; they are not a production solution or a native timing benchmark.

```ts
/** Finite planning models. These do not implement or qualify an Observe runtime. */
interface Event {
  readonly origin: "protected-call" | "observer-delivery";
  readonly sequence: number;
}
interface FeedbackResult {
  readonly callbacks: number;
  readonly dropped: number;
  readonly maximumQueued: number;
  readonly pending: number;
  readonly quiescent: boolean;
}

export function probeBoundedFeedback(suppressDeliveryEvents: boolean): FeedbackResult {
  const queue: Event[] = [];
  let callbacks = 0;
  let dropped = 0;
  let maximumQueued = 0;
  function admit(event: Event): void {
    if (suppressDeliveryEvents && event.origin === "observer-delivery") return;
    if (queue.length === 1) dropped++;
    else queue.push(event);
    maximumQueued = Math.max(maximumQueued, queue.length);
  }
  admit({ origin: "protected-call", sequence: 1 });
  // The fixed step limit observes the unfiltered cycle without running forever.
  while (queue.length > 0 && callbacks < 64) {
    queue.shift();
    callbacks++;
    admit({ origin: "observer-delivery", sequence: callbacks + 1 });
  }
  return { callbacks, dropped, maximumQueued, pending: queue.length, quiescent: queue.length === 0 };
}

interface SubscriptionIdentity {
  readonly subscriptionId: string;
  readonly generationId: string;
  readonly activation: number;
}
interface SubscriptionState extends SubscriptionIdentity { readonly enabled: boolean }

function sameNameAndGeneration(queued: SubscriptionIdentity, current: SubscriptionState): boolean {
  return current.enabled && queued.subscriptionId === current.subscriptionId
    && queued.generationId === current.generationId;
}

export function probeStaleActivation() {
  // The drain selected this event before disable but has not disclosed it.
  const queued: SubscriptionIdentity = { subscriptionId: "s", generationId: "A", activation: 1 };
  const disabled: SubscriptionState = { ...queued, enabled: false };
  const enabledAgain: SubscriptionState = { ...disabled, enabled: true, activation: disabled.activation + 1 };
  const identityOnly = sameNameAndGeneration(queued, enabledAgain);
  const exactActivation = identityOnly && queued.activation === enabledAgain.activation;
  return { identityOnly, exactActivation };
}

function require(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

export function runObserveContractDiscriminators() {
  const plain = probeBoundedFeedback(false);
  const filtered = probeBoundedFeedback(true);
  require(!plain.quiescent && plain.callbacks === 64 && plain.maximumQueued === 1
    && plain.dropped === 0 && plain.pending === 1, "one-slot queue alone does not stop feedback");
  require(filtered.quiescent && filtered.callbacks === 1 && filtered.pending === 0,
    "delivery-origin suppression makes this finite source quiescent");
  const staleActivation = probeStaleActivation();
  require(staleActivation.identityOnly && !staleActivation.exactActivation,
    "new activation must not receive old scheduled delivery");
  return { boundedFeedback: { plain, filtered }, staleActivation,
    scope: "bounded scheduling/identity discriminator; not LMU/native/runtime qualification" };
}
```

The Observe model source SHA-256 is
`88bf005b06e0e37eef9d910548d30f9ca220e053742a717d907e164654c48e4b`.
Do not turn a rerun of these models into a new mandatory CI gate. The actual
operation and solver claims still require the plan's installed/native corpus.

### Comparative findings: reuse semantics, not whole frameworks

| Reference | What transfers | What does not transfer |
| --- | --- | --- |
| Backstage backend extension points | Publish narrow owner-defined extension-point contracts from a separate library package; keep implementation internals out of consumer imports; prefer several small extension points over one broad service bag; reject duplicate contribution IDs; attribute module startup failures to the contributing module; use Add-only APIs where uninstall is sufficient, or an explicit singleton setter where exactly one provider is allowed | The documented register/init pattern collects module contributions before plugin initialization. It is a startup assembly pattern, not a documented dynamic A-to-B update protocol; it does not supply LMU generation publication, in-flight retention or live replacement |
| OSGi Service Layer / Declarative Services | A mature reference for dynamic service registration, discovery, binding, service removal, service scopes and lifecycle-aware dependency management; useful for understanding the complexity introduced by genuinely dynamic replacement | Do not adopt a global service registry, reflective discovery, bundle lifecycle, synchronous service-event callbacks or automatic service ranking as our selection policy. OSGi service events are synchronously delivered, and registration can re-enter listeners before registerService returns; that is not our proposed asynchronous best-effort Observe path. In this system the Host must explicitly bind a Replace provider; ties and ambiguity are refusal conditions, not "highest rank / oldest registration wins" |
| OpenTelemetry SpanProcessor | Strong precedent for treating observation as a distinct concern, specifying event boundaries, callback failure constraints and bounded batch/flush behavior | Its OnStart / OnEnd callbacks are synchronous and the specification says they should not block or throw. Do not expose plugin observers as synchronous middleware or make telemetry delivery determine the protected operation's result. Our proposed async best-effort observer queue is a separate Host contract, not an OTel guarantee |
| HashiCorp go-plugin | Keep transport handshake/version distinct from application capability contract; make process transport and authenticated channel explicit | A handshake cookie is not a security boundary; do not infer trust or isolation from a protocol handshake or transport selection |

Backstage's documented register/init pattern collects extension contributions before the owning plugin initializes; its example reads the collected actions from the plugin's init method after all extending modules have initialized. The same page recommends separate node-library exports, several small extension points, Add-only contracts when module uninstall is enough, and an explicit singleton setter when one provider is allowed. These are useful API-shape and failure-policy precedents, but they do not establish dynamic A-to-B publication, in-flight retention or replacement semantics. See [Backstage Extension Points](https://backstage.io/docs/backend-system/architecture/extension-points/) and [Backstage Plugin Modules](https://backstage.io/docs/next/backend-system/architecture/modules/).

OSGi explicitly models dynamic publish/find/bind, registration/removal and service events. Its Core service ranking has a deterministic automatic tie-break by service ID. That is a valid framework policy in OSGi's own registry, not a neutral rule we should silently import: our Replace decision belongs to the Host's admitted generation plan and must be explicit. See [OSGi Core 8 Service Layer](https://osgi.github.io/osgi/core/framework.service.html).

OpenTelemetry's SpanProcessor specification says synchronous start/end callbacks should not block or throw; its batch processor is a separate built-in mechanism. This reinforces the separation between an authoritative operation path and non-authoritative observation. See [OpenTelemetry Tracing SDK](https://github.com/open-telemetry/opentelemetry-specification/blob/main/specification/trace/sdk.md).

These comparisons reinforce the existing ownership decision: use narrow owner contracts for extension points, keep dynamic replacement on LMU's admitted lifecycle, let the Host select providers and enforce effects, and treat Observe as a separately budgeted side channel. None of these references is evidence that our proposed four-operation contract is already implemented or publicly admitted.

Internal sources:

- [EF plugin ecosystem scale and composition](../research/plugin-ecosystem-scale-and-composition.md)
- [EF plugin platform reload evidence](../research/plugin-platform-reload-evidence.md)
- [EF portable live-plugin mechanisms and library design](../research/portable-live-plugin-mechanisms-and-library-design-2026-11-17.md)
- [EF universal module graph qualification](../qualification/universal-module-extension-system/module-graph.md)
- [EF open module-system decisions](../qualification/universal-module-extension-system/unresolved-decisions.md)
- [Get Modular Assembly](https://github.com/agent-teams-ai/get-modular/blob/main/packages/assembly/README.md)
- [Get Modular Resources](https://github.com/agent-teams-ai/get-modular/blob/main/packages/resources/README.md)
- [LMU invocation contract](https://github.com/agent-teams-ai/live-module-updates/blob/main/src/features/update-operation/application/ports/invocation.ts)
- [Engineering Foundation Universal SDK](https://github.com/agent-teams-ai/engineering-foundation/blob/main/docs/reference/universal-sdk.md)

External primary sources:

- [Backstage extension points](https://backstage.io/docs/backend-system/architecture/extension-points/)
- [OSGi Declarative Services](https://docs.osgi.org/specification/osgi.cmpn/8.0.0/service.component.html)
- [IntelliJ dynamic plugins](https://plugins.jetbrains.com/docs/intellij/dynamic-plugins.html)
- [IntelliJ dynamic extension points](https://plugins.jetbrains.com/docs/intellij/plugin-extension-points.html)
- [npm semver](https://github.com/npm/node-semver)
- [npm install dependency algorithm](https://docs.npmjs.com/cli/install.html)
- [pnpm resolve-dependencies package](https://www.npmjs.com/package/@pnpm/resolve-dependencies)
- [vlt graph API](https://docs.vlt.sh/client/api-reference/graph)
- [Yarn Core Resolver API](https://yarnpkg.com/api/yarnpkg-core/interface/Resolver)
- [Yarn Project resolution source](https://github.com/yarnpkg/berry/blob/b2bd5beafa575306b87ad21617b1850aca65daf1/packages/yarnpkg-core/sources/Project.ts)
- [Yarn Core package](https://www.npmjs.com/package/@yarnpkg/core)
- [pnpm resolver package](https://www.npmjs.com/package/@pnpm/resolve-dependencies)
- [PubGrub solver design](https://dart.googlesource.com/pub.git/%2B/f27dcfdb/doc/solver.md)
- [Rust PubGrub implementation](https://github.com/pubgrub-rs/pubgrub/tree/65355b4a1192c5a0fadb81f301e6dea713ae78d8)
- [PubGrub Cargo manifest and dependencies](https://github.com/pubgrub-rs/pubgrub/blob/65355b4a1192c5a0fadb81f301e6dea713ae78d8/Cargo.toml)
- [PubGrub semver VersionReq-to-Ranges conversion and explicit lossy warning](https://github.com/pubgrub-rs/pubgrub/blob/65355b4a1192c5a0fadb81f301e6dea713ae78d8/version-ranges/src/semver.rs)
- [semver-pubgrub Cargo manifest](https://github.com/pubgrub-rs/semver-pubgrub/blob/6451217ccc1a384ef93e0943504d06c1dc0a8705/Cargo.toml)
- [Rust PubGrub DependencyProvider API](https://docs.rs/pubgrub/latest/pubgrub/trait.DependencyProvider.html)
- [PubGrub DependencyProvider source, including cancellation hook](https://github.com/pubgrub-rs/pubgrub/blob/65355b4a1192c5a0fadb81f301e6dea713ae78d8/src/solver.rs)
- [PubGrub upstream CI matrix](https://github.com/pubgrub-rs/pubgrub/blob/65355b4a1192c5a0fadb81f301e6dea713ae78d8/.github/workflows/ci.yml)
- [Buf breaking-change categories](https://buf.build/docs/breaking/rules/)

The research supports explicit small extension points, strict package identity,
separate compatibility claims, immutable locks, owner-defined authority and
cooperative lifetime contracts. It does not justify copying Backstage's trusted
in-process threat model, adopting OSGi service ranking as an implicit selection
rule, or promising IntelliJ-style unloading in a TypeScript process without
matching evidence.
