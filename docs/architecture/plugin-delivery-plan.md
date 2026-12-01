---
id: architecture.plugin-delivery-plan
type: architecture
status: proposed
owner: architecture
summary: Current plugin delivery responsibilities, headless boundaries, open contracts and evidence gates separate from the shared live-update operation.
---

# Plugin Delivery Plan

## Purpose

**Delivery map updated 2026-12-01.** This is the plugin-specific workstream for
Extension Foundation. The shared [foundation delivery plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/foundation-delivery-plan.md)
in Live Module Updates owns the cross-repository sequence and supported complete
update profiles. Its original proposed consolidation was published in
[PR #1](https://github.com/agent-teams-ai/live-module-updates/pull/1); the fixture-first
qualification successor was merged in [PR #2](https://github.com/agent-teams-ai/live-module-updates/pull/2)
at [`9c9952ad`](https://github.com/agent-teams-ai/live-module-updates/commit/9c9952ad1edac0c773921e6aa3db73777ce04c10).
Keep the two plans linked; do not copy the whole operation roadmap here.
The [LMU L0–L7 implementation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/first-operation-implementation-plan.md)
provides the shared operation steps. The [joint review record](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/reviews/implementation-plans-2026-11-25.md)
retains independent critiques and their corrections. These are current navigation
links; the source and execution baselines below retain their exact identities.

Use the [current work and phase handoff](#current-work-and-agent-handoff-2026-12-01)
to select the assigned scope. The [implementation sequence](#implementation-sequence-2026-11-25)
provides detailed steps; the [qualification successor](#qualification-successor-2026-11-25)
retains its dated source observations.
The [scoped authoring qualification](#scoped-authoring-qualification-2026-11-26)
adds executable exact-revision contribution evidence without admitting a package.

The owner wants user- and agent-authored plugins that persist across restart,
can be shared or transferred between applications, and can be enabled, disabled
or removed. Eligible built-in features should expose deliberate replacement
boundaries. Preserve this direction when creating new modules without treating
every helper as an independently installed plugin or promising arbitrary code
replacement. The [owner record](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md)
retains the vision and the choices that remain open.

**Fixture-first clarification, 2026-11-24:** qualify the foundation through
realistic test capabilities and independent test Hosts before applications are
ready. The fixture owns a concrete semantic contract, useful operation and
observable failure cases; it need not become a product. Browser, Desktop and
untrusted extensions constrain the architecture now. Successful execution,
isolation and later product adoption each retain their own evidence.

The checked main baseline and the open package implementation have different
delivery states, recorded below. Neither supplies a released public extension
SPI or complete production plugin Host. Test helpers are not shipping admission,
installation or lifecycle implementations. The November 23 70–75% rubric
concerns bounded live-update planning, not plugin completion.

## Current work and agent handoff, 2026-12-01

This is the execution entry for existing E0–E6, not another roadmap or admission
gate. The source review inspected main `65233d072c7010938b1d641ff70b1341769d76fb`
and the following open changes. Refresh their actual state before an edit,
handoff or merge; the recorded hashes identify observations, not adoption pins.

| Source and scope | What can be reused | Next boundary and owner |
| --- | --- | --- |
| Inspected EF main | Accepted decisions, bounded qualification and an intentionally empty production package catalog | Follow the effective owner decision in the actual checkout; do not import unpublished candidate packages as if released |
| [EF #70](https://github.com/agent-teams-ai/extension-foundation/pull/70), inspected `8e267427c96013a29f66521f7b2e0ddc565a8969` | Private core `matchContributions`, Node adapter `createNodeArtifactVerifier` / `verify` / `evaluate`, evidence verifier and its scoped ADR-0016 packet; candidate [execution table](https://github.com/agent-teams-ai/extension-foundation/blob/8e267427c96013a29f66521f7b2e0ddc565a8969/docs/architecture/plugin-delivery-plan.md#workstream-a-execution-2026-11-26) and [public package guide](https://github.com/agent-teams-ai/extension-foundation/blob/8e267427c96013a29f66521f7b2e0ddc565a8969/packages/node-artifact/README.md) | Existing EF owner closes applicable package/repository acceptance and ordinary merge for E0–E3 and its E6 subset; durable installation and production Host remain separate |
| [EF #75](https://github.com/agent-teams-ai/extension-foundation/pull/75), inspected `9ae84346952d66ef60070f94598828530a2d005f` | Candidate `VerifiedNodeArtifact.copyContent()` transfer through the Node adapter's public root | Reconcile the stacked source with accepted EF delivery, then qualify the exact transferred artifact with the LMU owner; no process-isolation claim follows from a byte-copy API |
| [EF #76](https://github.com/agent-teams-ai/extension-foundation/pull/76), reviewed planning source `8c1e493931d5225a423d1d3e3c0acb02a027c842` | Contract-first packaging, dependency/extension semantics and cross-owner acceptance proposals in this plan | Resolve the applicable OD-003 choice before dependent public exposure; a merged proposal or green document check does not accept a new ADR or qualify implementation |

After an owning change merges, route current work to its maintained owner file
and keep its original source/artifact/run links as evidence. Do not copy an old
success into a new head, confuse intended consumers with adoption, or reopen an
already accepted scoped decision because an older paragraph describes it as
open. Accepted ADR bytes and historical observations remain unchanged.

### Handoff for the selected E phase

Record the following in the existing implementation plan/PR for one assigned
slice. Reuse already accepted owner decisions while retaining the applicable
review and admission requirements; do not create a parallel work register. The
current implementation executor owns the entry.

| Handoff item | Minimum concrete content |
| --- | --- |
| Useful outcome and scope | Existing E phase, selected runtime/trust/update profile, observable user or fixture behavior, and excluded stronger claims |
| Owner and public seam | Owning repository and source, applicable accepted decision, existing public entrypoints/ports and files to change; name a demonstrated missing primitive before adding one |
| Prerequisites and parallel work | Exact required upstream artifact or contract, unresolved owner choice, next dependent action and independently useful work that can continue |
| Acceptance | Named positive and refusing scenarios, independently observed effects/state, relevant command or workflow, and limits of its supported environment |
| Evidence and completion | Implementation source, tested package/artifact, original run/receipt, remaining acceptance, merge/release/adoption state and the next owner action |

For E4/E5, first identify the actual installation, state, grant, custody and
restart-recovery implementations and their public ports. Keep any absent
primitive as bounded work at that owner; do not hide a new database, authority
or lifecycle engine in an EF adapter estimate. The
[E4 steps](#e4-durable-installation-and-owner-state) and
[E5 steps](#e5-invocation-disable-and-removal) already define their required
observations. Ordinary static library work selects only its relevant route and
does not wait for those stronger profiles.

## Boundaries

| Owner or role | Owns | Boundary |
| --- | --- | --- |
| Portable feature core | Reusable behavior and narrow semantic ports | No imports from a consuming product's internal domain model, UI framework, organization credentials, internal catalog or GM construction types |
| Get Modular | Neutral composition grammar, validation, construction and its qualified public mechanisms | No artifact trust, business grants, product canonical state or universal plugin runtime |
| Consumer composition adapter | Concrete declarations, profiles and mapping from core ports to GM and product services | Keep framework types at this edge; no second graph or service locator |
| Extension Foundation | Artifact identity, trust, distribution, installation/admission vocabulary and separately qualified extension primitives | No consumer domain model, duplicate composition core or implicit public SPI |
| Product feature and Host | Product authority, canonical state and transactions, grants, loading, admitted execution, migrations and actual custody | An artifact or successful construction does not authorize a product effect |
| Live Module Updates | Shared implementation of its supported complete update profiles; stronger profiles retain their own decisions | Reuses the real authority, state and lifetime owners; no second canonical control plane |

The Get Modular and Extension Foundation neutral cores do not import one another
under [ADR-0015](../decisions/0015-authorize-get-modular-semantic-extraction.md).
A consumer-owned outer adapter can use both. Portable behavior is not required
to import either foundation merely to be reusable. A portable capability can
own domain and application behavior; it does not import another application's
private model or transfer that application's authority. Headless means independent
of presentation; it does not mean independent of an explicit runtime profile,
permissions, state or effects.

An ordinary reusable library, a module adapter, a released package and a plugin
artifact are distinct roles. A distributable plugin adds reviewed metadata,
artifact/admission lineage and its applicable lifecycle to reusable behavior.
One plugin can provide several narrow contributions; their ownership and
permissions do not merge into a universal `PluginContext`.

## Foundation-first decision packet, 2026-11-24

The [global owner direction](https://github.com/agent-teams-ai/.github/blob/47a9cd50cc6e2297c036dab3d7883a6c823b1654/docs/architecture/ecosystem-vision.md)
confirms that the foundation serves multiple products. Independently usable
Get Modular and Extension Foundation neutral cores and product-owned operational
authority are accepted boundaries under
[ADR-0015](../decisions/0015-authorize-get-modular-semantic-extraction.md).
The retained production admission, package materialization and public-SPI
choices still need their owning decisions. This packet does not approve them.
Live Module Updates retains ownership of the proposed shared complete operation.

A compulsory runtime coupling neutral composition, artifact trust and product
activation for every consumer, and each product duplicating the same shared
update algorithm, are rejected counterexamples under those accepted boundaries.
They are not open alternatives. Product-specific policy, lifecycle hooks,
canonical state, custody and narrow integration adapters remain with their
actual product owners.

The remaining ergonomics question is direct library composition versus an
optional thin coherent entry point or integration preset that delegates to the
same independently usable mechanisms. Both preserve authority and independent
dependency closure. A coherent SDK or distribution is allowed within those
boundaries; no package per abstraction is required. Justify a package split by
independent usage, trust, delivery or dependency needs.

Compare authoring effort, dependency closure, independent release/versioning,
native/browser placement, failure behavior and independently wired consumers.
Qualify the selected profile through a representative authoring, installation,
invocation, supported update and removal flow. Prove that direct-library and
integrated paths execute the same mechanisms without a second shared update
algorithm or canonical authority. Add the thin surface only when this evidence
shows a concrete need. Keep detailed implementation and test estimates with
the selected scope and current LMU plan; do not budget a duplicate operation.

### Open contribution vocabulary

Extensible, owner-defined typed contributions are the confirmed direction. A closed category enum and arbitrary untyped payloads are rejected counterexamples, not open alternatives. A namespaced versioned envelope remains a candidate contract shape; keep its exact schema and required/optional compatibility negotiation open in OD-003 for the selected boundary. Contribution identity and compatibility must be explicit; artifact installation does not grant an effect. Product-specific extension point semantics, trust tier, data and invocation remain at the owner. Support only the negotiated required/optional capabilities. A new independent consumer's typed contribution must not require editing the neutral core or exposing a global service bag. UI remains optional and headless behavior may also be used as an ordinary library.

### Plugin dependency and non-fork extension composition — owner discussion, 2026-11-30

**Status: proposed architecture to qualify; not an accepted ADR, public manifest schema,
Get Modular API change, production dependency resolver or current release gate.**
The owner is evaluating whether independent plugins should be able to build on,
extend, decorate or deliberately replace other plugins without maintaining forks.
The recommended direction is yes, through public contracts and typed extension
points, not through direct imports of another plugin's private implementation.

#### Keep five relationship types separate

The word "dependency" is overloaded. Do not encode all of these as one edge:

| Relationship | Meaning | Resolving/owning authority |
| --- | --- | --- |
| Artifact requirement | Plugin B requires an installable artifact A at a compatible version; transitive artifact closure is required to install/run B | EF verifies artifact identity, versions, provenance and immutable bytes; the product Host owns installation intent and selected lock |
| Host/peer capability requirement | B requires a semantic capability/contract supplied by the Host or one selected provider; the provider need not be bundled into B | Product Host owns provider selection and grants; GM validates the selected module/capability graph |
| Optional capability integration | B gains a feature when a compatible provider is present; B remains useful without it | Consumer contract defines explicit degraded behavior and reports an omission; no unsafe optional static import |
| Bundle/co-install set | A group is suggested or installed together for convenience, but members have no functional dependency on each other | Catalog/Host owns bundle UX; each member remains independently manageable |
| Extension relationship | B contributes to a public extension point owned by A or the product, using a declared operation such as add, decorate or replace | Extension-point owner defines semantics; product Host composes, selects and authorizes contributions |

Required and extends are not synonyms. A plugin may depend on a capability
without modifying it; another plugin may extend a public slot without importing
the target plugin's implementation. A co-install bundle must never be treated as
a dependency edge.

#### Separate the three runtime graphs

Source/build dependencies are a fourth, separate graph as described in the
later four-domain refinement. The runtime graphs are:

1. **Artifact graph (EF + Host):** immutable publisher/plugin identity, compatible
   artifact version constraints, transitive dependencies, source/provenance and
   selected artifact digests. Resolve this graph before executable evaluation.
2. **Module/capability graph (GM):** already-selected module declarations,
   required/optional/ordered-many slots, explicit provider bindings, cycle and
   compatibility validation, deterministic immutable plan. GM must not learn
   OCI artifacts, catalogs, registry discovery, publisher trust or SemVer
   package resolution.
3. **Extension composition graph (product Host):** target extension point,
   contract revision, contribution identity, permitted operation/cardinality,
   explicit ordering and selected effective implementation. It is product
   behavior, not a global plugin registry or a second GM compiler.

The consumer-owned adapter maps verified and selected artifact contributions
to GM module declarations and Host-owned extension-point contracts. Get Modular
does not resolve or install plugins; EF does not decide product behavior or
compile a second module graph; LMU coordinates only the selected affected
replacement cohort and generations.

#### Recommended dependency semantics

The first useful profile should distinguish:

- **Required artifact dependency:** the exact publisher-scoped plugin identity
  must be installed at a compatible version. Missing or incompatible
  dependencies reject the candidate before evaluation.
- **Optional capability integration:** absence is allowed only when the feature
  has a declared degraded behavior. The Host reports the omission; code must
  not import/use the optional provider unconditionally. An absent optional
  capability does not itself authorize installing a provider. A receiver's
  authorization denial must not be disguised as optional absence.
- **Peer/Host requirement:** a supported Host or capability contract must be
  supplied by the selected Host/provider. Avoid bundling a duplicate Host
  runtime or relying on an accidental second copy.
- **Bundle:** convenience only; not a runtime requirement.

Authoring may declare tested compatibility ranges, but the Host resolves the
chosen set to a lock snapshot containing exact immutable artifact digests,
publisher/source identity, contract revisions and dependency edges. Runtime
must not re-resolve a floating range or fetch "latest". Reject dependency cycles,
unsatisfied required edges, conflicting constraints and unsupported contract
revisions before executing plugin code. Do not silently choose by install order
or "latest wins". For the first supported Host profile, prefer one selected
version per plugin identity per installation scope; side-by-side versions need
a separate identity/state/isolation proof rather than accidental duplication.

A plugin dependency does **not** inherit another plugin's grants. Every artifact
is independently verified/admitted; each plugin receives only its own
Host-approved capabilities. A transitive dependency cannot silently acquire
credentials or authority from its dependent plugin. Dependency resolution is not user
consent.

#### Recommended extension semantics

The extension-point owner publishes a small, versioned contract separately
from private implementation details. A dependent plugin compiles against that
contract package/port, not the target plugin's internal classes or mutable
container. If runtime functionality truly requires target A to be installed,
declare that artifact requirement separately.

| Operation | Meaning | Default policy |
| --- | --- | --- |
| Add | Add an independent action/provider/processor/panel/strategy to a multi-provider slot | Preferred first implementation; owner declares cardinality and deterministic order |
| Decorate | Wrap a supported operation with a typed before/after/around contract | Opt-in only when the owner explicitly publishes a decorator contract, error/short-circuit semantics and deterministic chain order |
| Replace | Supply an alternative for a replaceable single-provider slot | Opt-in only when the owner declares the slot replaceable and the Host explicitly selects exactly one implementation |
| Remove | Remove another plugin's contribution | Not an arbitrary third-party operation; uninstall/disable is Host-owned. Any administrative override must be an explicit owner contract |

Add is the recommended minimum. Do not promise arbitrary monkey-patching,
subclassing private classes, runtime prototype mutation, global interception,
or last-installed-wins. Decorate and replace must not be inferred from
installation order. Extension-point conflicts, ordering constraints and cycles
must be rejected or resolved by explicit owner policy before activation.

This approach should permit a useful third-party plugin to add review strategies
to a GitHub integration, add a renderer to a data provider, or replace a
deliberately replaceable strategy without forking the provider itself.

#### Lifecycle and compatibility consequences

- Installing B resolves and verifies the full required artifact closure before
  any candidate code runs; the user can inspect which transitive plugins will
  be installed and which capabilities each requests.
- Updating A computes the affected dependent and extension-point closure. A
  change that breaks B's required contract is rejected or requires a coordinated
  compatible update; optional consumers may enter their declared degraded mode.
- Removing A is refused while required dependents remain unless the user
  explicitly approves a cascade plan. Optional dependents are disabled/degraded
  with an actionable reason. User data is not deleted by dependency removal.
- In-flight work remains pinned to its admitted artifact/generation and original
  effect identity. LMU handles safe replacement; a dependency range does not
  authorize switching code underneath an invocation.
- Revocation, quarantine or a changed permission request is applied by the
  actual Host/receiver, not inferred from dependency presence or a signed bundle.

#### Smallest qualification slice

Use the same A/B/C/D fixture as the refined qualification plan below: base
plugin A, extension plugin B, optional integration C, unrelated plugin D and
one independently wired Host. Before generalizing resolution, prove:

1. B requires A through a public contract; install/activation refuses when A is
   absent or incompatible.
2. B optionally integrates with C and remains useful without C.
3. B adds a contribution to A's public extension point without importing A's
   private implementation; A's public contract can evolve independently.
4. If a real consumer needs replacement in this profile, A's replaceable
   strategy accepts one explicit replacement; duplicate or ambiguous replacements
   fail, and installation order does not change outcome. Otherwise defer this case.
5. Missing required dependencies (including transitive ones), forbidden runtime
   cycles and genuinely incompatible constraints fail before code evaluation;
   a successful lock records exact artifact digests.
6. B does not inherit A's permissions; denied receiver effects remain denied.
7. Updating/removing A reports B's impact, preserves admitted work and data, and
   never deletes unrelated D or borrowed resources.

Reuse existing GM graph/conformance, EF artifact admission and LMU lifecycle
fixtures. Do not create a second dependency solver, plugin manager, event bus or
update engine merely to prove the relationship.

#### Estimates and unresolved owner choices

Estimates are incremental for one representative Host after reuse of current
GM/EF/LMU mechanisms; they are not additive to the existing E0–E6 budget.

| Slice | Reliability | Confidence | Complexity | Production LOC | Test LOC |
| --- | ---: | ---: | ---: | ---: | ---: |
| Artifact dependency metadata + exact resolved lock adapter | 9 | 8 | 5 | 250–600 | 500–1,000 |
| Public extension-point contract + add-only composition | 9 | 8 | 4 | 200–450 | 350–700 |
| Decorator/replace semantics after first real consumer | 8 | 7 | 6 | 200–500 | 400–800 |
| Host adapter from verified artifact contributions to GM/Host graph | 9 | 8 | 5 | 150–350 | 300–600 |

**Recommended order:** first settle the semantic contract and one fixture;
then qualify artifact resolution, optional/peer capability checks, co-install
intent and add-only extension points; only implement decorator/replace where a
real consumer proves value.
Do not make every package a plugin or every module an independently
distributable artifact.

Open owner choices: whether the first public contribution contract is add-only
(recommended) or includes one explicit decorator/replace case; whether the first
artifact dependency range is exact or a narrow tested SemVer range resolved to
an immutable lock; and whether the first Host needs more than one selected
version per plugin identity (recommend no). Record these in OD-003 before
dependent production API work. This proposal does not alter accepted ADRs,
Get Modular's current API, the public SPI evidence floor or any existing
release/qualification gate.

### Package-management reuse and tiered customization — owner review, 2026-11-30

**Status: earlier recommended target architecture; see the owner-confirmed
direction below for the current scope and remaining choices.** Not an accepted
ADR, runtime implementation, package-manager product or public SPI. This section
incorporates the fifth 20-round research campaign in
[Engineering Research #34](https://github.com/agent-teams-ai/engineering-research/pull/34)
and preserves the accepted EF/GM/Host/LMU boundaries.

#### Backstage clarification

Backstage is a developer-portal platform with a substantial plugin architecture,
not a neutral general-purpose module kernel. Its frontend plugin/extension tree
and backend plugin/module system are useful precedents. Backend modules extend
one target plugin through exported Extension Points and are installed in the
same backend instance. The target plugin's extension-point contract is exported
separately from its backend implementation package. This is a valuable pattern,
not a model to copy as our universal runtime.

#### No bespoke package manager

Do not build a new artifact registry, blob protocol, signing format, package
manager, archive format or general-purpose dependency engine.

| Concern | Reuse | Our owner-specific work |
| --- | --- | --- |
| Source/build dependencies and SDK packages | Existing pnpm/npm workspace, package manifests and lockfiles | Keep build-time dependencies distinct from runtime plugin requirements |
| Plugin artifact storage/transport | Accepted OCI Distribution, ORAS, GHCR and Harbor baseline (ADR-0002) | Plugin metadata profile, registry conformance and user-friendly orchestration |
| Artifact signatures and identity | Accepted Cosign baseline | Verify the exact immutable OCI digest and approved publisher/build identity |
| Update metadata freshness | Evaluate TUF for repository metadata rollback/freeze/delegation threats | Do not duplicate TUF unless a concrete threat-model gap remains; Cosign and TUF are complementary |
| Version/range parsing | Maintained SemVer implementation | Plugin compatibility policy and clear diagnostics |
| SBOM/provenance/security signals | CycloneDX/SPDX, SLSA provenance, existing vulnerability scanners, GitHub Dependency Review and OpenSSF Scorecard | Define required evidence, freshness, severity and exception policy |
| User experience | Small product CLI/API facade | Search, inspect, add, update, remove, list, why, lock diff, verify and doctor |

Do not use npm Arborist as the authoritative plugin runtime resolver: it models
npm's logical dependency graph over a physical \`node_modules\` tree and npm
installation semantics. Do not treat pnpm's lockfile as our plugin lock. Do not
use Webpack Module Federation as a security boundary or plugin manager. These
tools remain useful in their own build/frontend contexts.

A small deterministic EF/Host resolver is still needed for plugin-specific
metadata and policy. That is not a bespoke package manager: it does not store
blobs, publish registries, invent signatures, run lifecycle scripts, install
Node dependency trees or own product activation. It resolves a bounded graph
and emits a versioned immutable lock containing publisher/plugin identity,
selected version, OCI digest, contract revisions, dependency edges and target
profile. Host owns the selected installation lock and state.

#### Keep four graph domains distinct

1. **Build dependency graph:** pnpm/npm dependencies used to build the plugin
   and its contract/SDK packages.
2. **Artifact dependency graph:** EF/Host graph of installable OCI plugin
   artifacts, explicit required artifact edges and exact selected digests.
   Peer/Host and optional capability requirements are compatibility predicates
   over selected providers, not implicit artifact edges. Co-install bundles
   describe desired installation intent, not dependency closure.
3. **Module/capability graph:** Get Modular graph of already selected typed
   providers, explicit required/optional/ordered-many bindings, cycles and
   deterministic composition.
4. **Extension contribution graph:** product-owned graph of contributions
   attached to public extension points and their effective selection/order.

Authorization is not inherited along any of these edges. It is evaluated by
the actual product authority/receiver for the current actor, tenant, resource
and operation. An artifact dependency, contract package, bundle or extension
relationship never grants access to secrets or effects.

#### Dependency resolution policy for the first useful profile

- Authors declare tested compatibility ranges; resolution chooses exact versions
  and immutable artifact digests. Runtime never resolves floating tags or
  fetches "latest".
- Use one selected version per plugin identity per Host installation scope in
  the first profile. Side-by-side versions require explicit identity, state,
  isolation and compatibility proof.
- Reject missing required dependencies, cycles, conflicting constraints,
  unsupported Host/contract revisions and invalid target profiles before
  candidate code evaluation.
- Optional capability absence is valid only with explicit degraded behavior;
  it must not leave an unconditional import or undefined service.
- Peer/Host requirements refer to a Host-supplied contract/runtime and do not
  bundle a second Host.
- Bundles are co-install convenience only; they do not create functional
  dependency or authority.
- Do not silently use latest-wins, nearest-wins or install order to resolve
  incompatible plugin versions. Return the full conflict path and remediation.
- Keep the first solver bounded and deterministic. OSGi's generic
  requirement/capability model is a useful future reference, but a full
  expression language/general SAT resolver is not justified by the first
  consumer.

#### Contract package versus runtime artifact

A plugin may build against a small public contract/SDK package (types, schemas,
identifiers and error definitions) without importing the target plugin's private
implementation. Keep conformance fixtures in the testing surface, outside the
production contract dependency closure. If the target artifact must actually
provide the runtime extension point, declare that artifact requirement
separately. A compile-time peer dependency is not proof that the runtime
provider is installed, compatible, active or authorized.

Each extension point has one owner and a small versioned contract. Prefer
multiple narrow extension points over one universal plugin service API.
Contract package version, plugin artifact version, contribution contract
revision and Host API version remain distinct identities.

#### Recommended customization model: tiered, owner-governed openness

The recommendation is a hybrid of controlled public contracts and progressively
more powerful opt-in operations. It is not a first-party trust bypass.

| Tier | Operation | Default contract |
| --- | --- | --- |
| 0 | Configure | Declarative settings/policies; no code interception |
| 1 | Add | Default public contribution operation; multi-provider or explicit singleton slot |
| 2 | Observe | Read-only lifecycle/telemetry hooks; cannot suppress or authorize effects |
| 3 | Decorate | Explicit transforming pipeline with order, errors, cancellation and short-circuit semantics |
| 4 | Replace | Explicit replaceable singleton slot selected by the Host in an immutable profile |
| Separate profile | Arbitrary custom UI | Own renderer/sandbox/asset/lifecycle boundary; not business-code replacement |

Any publisher may implement a public extension contract if it passes the same
artifact admission, compatibility, capability and Host policy. Trust level
selects execution isolation and installation policy; it does not grant wider
business permissions or change the semantics of an extension point. Internal
first-party/private extension points may be more specialized, but remain
explicitly owner-controlled.

**First implementation:** Configure + Add. Read-only Observe may be included
only where an actual consumer needs it and ordering is unambiguous. Keep
Decorate and Replace in the contract roadmap but do not expose them until a
real independent consumer requires the semantics. Arbitrary monkey-patching,
private-class imports, mutable global service bags, last-installed-wins and
unrestricted interception remain rejected.

For Decorate, define a typed pipeline and explicit ordering constraints;
never let registration/install order become business semantics. Separate
read-only observers from mutating decorators. A decorator cannot swallow
authorization failures or change the authenticated actor. For Replace, the
owner must explicitly mark a slot replaceable and the Host selects exactly one
provider; duplicate or ambiguous replacements fail before activation. Removal
of a contribution is Host-owned uninstall/disable, not an arbitrary API call
from another plugin.

#### Lifecycle and first qualification

Use one base plugin A, extension plugin B, optional integration C and unrelated
plugin D in one independently wired Host. Prove:

1. B consumes A's separate public contract package and requires A's artifact
   only where the runtime extension point needs it.
2. A's private implementation can change without breaking B when the public
   contract remains compatible.
3. B adds one contribution; C is absent and B degrades explicitly; D remains
   unaffected.
4. A version conflict/cycle/unknown contract is refused before evaluation and
   the exact lock is reproducible.
5. B does not inherit A's credentials or grants; receiver denial remains final.
6. Updating A reports affected dependents; removing A is blocked while required
   B remains unless an explicit cascade is approved.
7. In-flight work stays pinned to its admitted artifact/generation/effect
   identity; LMU coordinates the supported replacement.
8. Uninstalling B removes only B's contribution and preserves canonical user
   data, A, C and D. Co-install B and D in a bundle for the negative control:
   bundle membership alone must not block removal of B or cause removal of D.
   With C absent, B must not silently install it; a denied effect remains a
   receiver denial even if the integration is optional.

Reuse current GM graph/conformance, EF artifact admission, Host authority and
LMU lifecycle fixtures. Do not create a second resolver, registry, plugin
manager, installer, event bus or updater.

#### Cost and confidence

The earlier estimate for one representative Host remains provisional:

- Artifact metadata + bounded exact-lock resolver adapter: 250–600 production
  LOC and 500–1,000 test LOC.
- Add-only extension-point contract/adapter: 200–450 production LOC and
  350–700 test LOC.
- Decorate/Replace only after evidence: an additional 200–500 production LOC
  and 400–800 test LOC, depending on the selected semantics.

These are incremental estimates, not a complete product Host or a second
lifecycle-engine budget. Reusing OCI/ORAS/Cosign/registry tooling means no custom
registry, signing system or artifact store is included. The full 20-round
research, sources, trade-offs and anti-patterns are recorded in the linked
Engineering Research study. This section does not amend accepted ADRs or
authorize implementation by itself.

### Owner-confirmed direction and scale safeguards, 2026-11-30

The owner confirms the dependency/composition direction above and explicitly
requires separate contract and implementation packages for independently
consumable plugins and modules, with maintained authoring best practices.
Design for a 10–100 million LOC multi-repository ecosystem and a catalog of
10,000–100,000 independently authored plugins. Catalog population, installed
scope, active execution, concurrent work and number of tenants are different
dimensions; these figures are design targets, not supported capacity.

The first useful profile remains static/headless where possible, Configure +
Add for contributions, an exact artifact lock, explicit Host provider selection
and no inherited authority. Do not implement the stronger profiles merely to
anticipate the catalog size. The exact versioned schema, public SPI, runtime
selection, compatibility window and publication/admission decisions remain
with their accepted owners. The [145-round study](https://github.com/agent-teams-ai/engineering-research/blob/7d433b0f4b212d443b3dfe33b7fe43ed64ee5382/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#sixth-research-campaign--irreversible-contracts-and-failure-at-ecosystem-scale-rounds-116145)
records 30 additional research lenses and their counterexamples.

#### Contract-first authoring profile

A new independently composable module/plugin has separately addressable
contract and implementation packages, not merely two source folders or barrel
exports in one runtime package. A package boundary need not be a separate
repository, process, database, or independent release pipeline. The same
workspace may contain both. Keep ordinary private functions and cohesive
feature slices inside their actual module; do not split every interface or
endpoint into a package. Preserve the existing Feature Module Standard (FMS)
and repository admission rules. A changed immutable standard requires its
own successor/adoption; no unrelated legacy migration is assigned.

**Packaging clarification — tree shaking is complementary.** The owner asked
whether unused implementation code can simply be eliminated by a bundler.
Keep separate contract/implementation packages at the independently consumed
public or replaceable module/plugin boundary, including a static provider
with independent consumers. For a cohesive internal feature with the same
dependency, release and lifecycle boundary and no independent contract-only
consumer, one package with explicit public subpath exports or private types is
sufficient unless its accepted local profile requires more. This is a
scope clarification, not permission to weaken adopted CMS/FMS requirements.
A package split is not a separate repository, separate release pipeline or
security isolation requirement.

The [package-boundary spike and priority register](https://github.com/agent-teams-ai/engineering-research/blob/5e12b42fd467490f799c0e11137ac29b0c38211d/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#maintained-evidence-and-priority-register-2026-11-30)
observed Node/npm 5/5 passing cases on local packed fixtures: a contract
subpath avoided evaluating the implementation but did not remove the
implementation's required dependency from npm installation. Separate
contract packaging removed that dependency from the contract consumer.
Tree shaking may remove unreferenced ESM code from a particular bundle;
it cannot determine the installation closure, independent version identity
or authorization. Do not rely on tree shaking for admission or containment.
A [hosted synthetic follow-up](https://github.com/agent-teams-ai/engineering-research/blob/a978e81682f1221af791b4b3f1177281facb6b8f/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#hosted-follow-up--pinned-ts7-pnpm-and-representative-bundler-s) now passes
ten cases with Node 24.22.1, pnpm 11.25.0, native TypeScript 7.0.2 and
esbuild 0.28.1. Pure combined and split contracts produce identical
31-byte bundles, but only the separate contract excludes the required
implementation dependency from the installation lock. Correct side
effects survive, an incorrect sideEffects declaration loses behavior,
and the browser-target Node-only root fails while the contract subpath
works. This is a bounded synthetic result; actual owner packages, selected
product bundlers and supported runtime profiles still require their own
qualification. It is not product UI or security evidence.

Preserve the adopted [GM CMS contract descriptor rules](https://github.com/agent-teams-ai/get-modular/blob/main/docs/architecture/common-assembly.md#module-packages-and-contracts):
the narrow approved GM authoring descriptor dependency is not a product
implementation or Host/loader dependency. Portable semantic contracts need
not depend on a composition engine; do not add a second descriptor protocol
or change exact current revision matching. Reuse admitted GM mechanisms
where they apply.

Use the following division of responsibility. Package names are illustrative,
not a newly approved naming scheme or manifest format.

| Surface | Responsibility | Dependency direction |
| --- | --- | --- |
| Contract package | Owner-scoped capability and extension-point identity, public semantic inputs/results/errors, stability, relevant schemas and behavioral semantics | No implementation, Host/loader, product-private domain, UI, or infrastructure SDK imports; narrow owned public contracts and admitted profile-specific descriptor authoring API only |
| Implementation package | Portable behavior, feature-private domain/application ports, implementation factories and actual effects through injected ports | Implements the public contract through explicit mapping where necessary; never the reverse |
| Optional adapter package | Host assembly, transport, persistence, renderer or target-specific integration | Depends on the applicable contract and implementation/Host boundary; optional for ordinary headless consumers |
| Testing surface | Independent expected cases, negative cases, contract fixtures and conformance | Separate testing entrypoint or package when justified; no test framework in the production contract closure |
| Installed plugin artifact | Declared contributions and exact executable artifact identity, target, dependency and evidence metadata | Uses EF/Host admission and GM/LMU only at their proper seams; not an npm contract dependency |

A public semantic contract is not automatically a wire schema. At a transport
boundary, keep outer DTOs distinct from domain/application models and map them
in adapters under FMS. Pure static use need not pay for serialization or a
registry lookup. Contract packages may export inert runtime validators or
identifiers; importing one must not acquire resources, register effects,
initialize a Host, load an implementation, or grant permissions. Do not use
JavaScript class, Symbol or singleton identity across independent package
copies, realms or artifacts as the public identity. Use explicit scoped IDs,
and record the version relationship at the real crossing seam.

Every public contract needs an owner, declared exports, version/stability
policy, and meaningful compatibility definition. Document behavior where
callers can rely on it: default values, ordering, cardinality, nullability,
errors, cancellation, timeouts, retry safety, state/effect ownership,
authorization, privacy, limits, and delivery semantics as applicable. Public
semantic API, artifact, supported Host API, state/schema revision, generation,
configuration and invocation identities must remain distinguishable.
Do not require these fields for a private pure helper. Preserve the accepted
MVP/release policy and actual existing commitments; do not silently introduce
a fixed support period before the owner selects one.

Use explicit package exports and prohibit cross-module deep imports. Qualify
the built package with an external consumer that sees no workspace aliases,
source checkout or foreign private implementation. An ordinary consumer of
the contracts must not install the implementation transitively. Independently
built implementations must satisfy the same meaningful behavioral and negative
contract cases. Separate compile checks, API surface review, schema checks,
behavior, and actual security/Host evidence. Reuse existing FMS/CMS/Foundation
checks and test runners; evaluate declaration-diff tooling against the pinned
TypeScript toolchain rather than introducing a second checker. No Go or other
upstream toolchain migration follows from this direction.

At first stable publication, declare supported consumer/Host ranges,
deprecation, remediation and compatibility tests. Preserve old supported
readers and data where promised; never reuse retired persisted identities.
Strict admission/authority inputs and additive public outputs require distinct
unknown-field policies. A successful typecheck or unchanged SemVer is not
proof of behavior compatibility. State migration remains the data owner's
decision; LMU coordinates the qualified operation and recovery, not a second
state writer. No indefinite compatibility shim or speculative v2 package.

#### Scale pre-mortem and earliest irreversible boundaries

Before the corresponding boundary is used widely, close these six decisions
in the applicable E0/owner packet or link its existing accepted resolution.
They define the smallest supported profile, not a demand to implement every
future profile before an ordinary feature can ship. The counterexample belongs
to existing conformance or the selected E phase; it is not a new global gate.

| Decision before the boundary spreads | Owner and concrete discriminator | Later, only if measured or required |
| --- | --- | --- |
| Public identity and ownership | Semantic owner names stable contract/slot identities and the existing revision rule; distinguish package version, artifact digest, provider, installation and generation. Independent packed copies identify the same declared contract without singleton or class identity | Additional namespaces or side-by-side versions only with an owner-qualified need; no identity reuse to disguise a breaking contract |
| Behavioral compatibility | Contract owner states supported revisions and required/optional, error and cancellation behavior. An independently built old consumer must still observe the promised result, or receive the declared incompatibility outcome | Broader negotiation or a support window only after actual compatibility evidence; no perpetual compatibility promise |
| Import and dependency closure | Contract/implementation owners prove contract-only installation excludes implementation/Host/UI dependencies. EF/Host distinguish build, artifact and selected runtime requirements; a supported satisfiable diamond must produce an exact lock and unrelated D stays outside impact | General solver, incremental indexing, additional renderers and language adapters only when the declared profile or measured load requires them |
| Extension semantics | Extension-point owner starts with Configure + Add and explicit cardinality, configuration precedence and order. Two independent contributors produce the declared order or a clear pre-activation conflict; optional absence differs from denied or failed execution | Read-only Observe when useful; Decorate/Replace only through a selected behavioral and lifetime contract, with explicit replacement authority |
| State and continuity | Actual state/resource owners define durable data, version/generation/effect identities, rollback compatibility and cleanup custody. Restart or an unknown result preserves the original operation and never claims that restoring old code reverses committed data | Stronger LMU continuity, migration and cross-process recovery only for a selected qualified profile; no arbitrary hot-unload promise |
| Authority and execution profile | Host and effect receiver keep requested permissions, artifact trust, current grants and supported target distinct. Changed grant/provider/contract/state inputs invalidate a stale preview; importing a package or depending on a plugin grants no extra authority | Additional isolation, federation and fleet policy only after separate owner evidence; no new shared authority store |

Catalog capacity and active execution scale remain separate measurements.
Bound metadata work and diagnostics now; add large indexes, fleet rollout and
operational UI after the selected graph and real operating evidence justify them.

The first dependency planner must not claim full general SemVer solving if its
constraint subset is narrower. A parser only validates ranges. A greedy
latest-version selection is insufficient for a graph with compatible lower
choices. Test the satisfiable diamond, unsatisfiable diamond, greedy-failure
diamond and forbidden runtime cycle. If the first profile does not support
branching, reject the unsupported constraint/profile before evaluation, not
as a proven unsatisfiable graph. Distinguish genuine conflicts from metadata
unavailability, unsupported requirements and exhausted planning budgets.
Reuse existing libraries and compare a maintained solver (for example PubGrub)
when the bounded profile warrants it. If the first profile promises arbitrary
transitive compatibility ranges, correct solving for that constraint set is
required before public exposure; defer only unsupported broader semantics.
See the [resolver comparison and trigger](https://github.com/agent-teams-ai/engineering-research/blob/d37b2407507087270a5b352b6cb28461ccc281a7/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#maintained-evidence-and-priority-register-2026-11-30).
No new solver dependency is selected here. One selected version per plugin identity per installation scope remains
the initial recommendation. Keep version, target variant, provider and scope
identities distinct so future side-by-side versions can be qualified without
pretending that the current state/authority model already supports them.

Keep planning deterministic over explicit metadata snapshot, policy revision,
Host capabilities, desired installation and prior lock. Runtime never
re-resolves the lock. Bound explored candidates, metadata bytes, memory,
elapsed work and diagnostic size; a resource stop must have no partial
installation or execution. Preflight dependent impact and permissions
separately. Reverse dependency indices and memoization are implementation
choices; verify incremental output against full recomputation before skipping
required work. Do not scan or activate every catalog plugin on startup.

#### Evidence triage and conditional implementation

The [maintained research register](https://github.com/agent-teams-ai/engineering-research/blob/main/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#maintained-evidence-and-priority-register-2026-11-30)
is the cross-topic evidence index (PF-01–PF-15); pinned links above retain
historical observations. Product delivery remains in the existing E0–E6 and
[LMU competitive plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/competitive-extension-implementation-plan.md);
do not make a second implementation backlog or gate. Keep three distinct
facts: decision status, evidence class and execution status.

| Priority / gate | First useful work in the applicable owner scope | Stop / defer condition |
| --- | --- | --- |
| P0 — before first public contract | PF-01/02: separate packages or justified private subpath, stable ID and current revision semantics, packed dependency/declaration closure and behavior | No stable public SPI/admission claim until the applicable owner gate; no speculative version window |
| P0 — before interdependent installed artifacts | PF-03/06: bounded artifact planner, exact lock and Configure + Add, explicit required/optional/peer/bundle and rejecting cases | No generic solver or mutation pipeline unless real constraints demand it; distinguish unsupported profile, conflict and resource stop |
| P0 — before protected execution / durable mutation | PF-04/05: receiver authorization, state custody, generation, recovery and trust invariants | Do not publish an unqualified trust/continuity or rollback promise |
| P1 — next applicable foundation evidence | PF-07–11: independent packed author task, actual Headless/UI, installed lifecycle, selected isolated profile and real build/authoring measurements | Reuse existing owner-qualified slices; strategic Browser/Desktop/untrusted targets remain planned, not universally blocking static authoring |
| P2 — after concrete demand | PF-12–15: Decorate/Replace, multi-version graph, solver expansion, index optimization and scaled support | Trigger on an actual owner extension point, unrepresentable valid graph, measured bottleneck or support burden; no new universal subsystem |

The [PF-03 executed finite counterexample](https://github.com/agent-teams-ai/engineering-research/blob/881a2279c8e0fd617d951c33d2771cae8d847acf/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#pf-03-evidence-update--newest-first-is-not-a-complete-resolver)
passed 3/3 assertions with npm's local SemVer library. The newest A version
and the selected B require incompatible C versions, but a lower A version
gives one valid lock; a tighter root range gives a genuine absence of compatible versions.
Use that independent example in the actual planner tests; the spike does
not qualify EF or select a solver. Follow the current
[research PR](https://github.com/agent-teams-ai/engineering-research/pull/34)
for successor evidence; the pinned links preserve the exact observations.

When new research or a spike changes a claim, update the PF row and the
applicable owner decision/plan; retain exact old evidence. For current
GM/EF/LMU work consult the owner ledger before opening implementation.
Record independently applicable test gaps and run the smallest discriminator
before expanding a profile. Research or a green document check is not
implementation, qualification or new work authorization.

#### Qualification and implementation ordering

Extend existing E0–E6 fixtures and admission, not a second roadmap or gate.

1. E0: approve scoped contract/implementation boundaries, actual owners,
   supported profile and the minimum identity/compatibility/state semantics.
   Define the A/B/C/D fixture and rejecting observations before code.
2. E1/E2: qualify packed contract-only consumer, separate implementation,
   private import rejection, declarations/exports, alternative implementation
   and old consumer behavior against a compatible revision. Demonstrate that
   independent implementations conform rather than merely sharing a mock.
3. E2/E3: prove artifact versus build dependencies, exact deterministic lock,
   required/optional/peer/bundle meanings, conflict/unsupported/budget reasons,
   variant identity and no code evaluation until admission. Reuse existing
   GM composition fixtures instead of reimplementing them.
4. E3/E4/E5: integrate the already planned Host admission, authorization,
   contribution activation, affected update/removal, state custody, cleanup and
   restart/rollback evidence. Show unrelated D remains unaffected.
5. E6: qualify only advertised independent Host, runtime/trust, compatibility
   and optional UI/live profiles. Public SPI remains subject to accepted
   independent-implementation and admission rules.

After the first useful slice, measure synthetic catalogs at 10k and 100k
entries, and independent installed graphs at 10, 100 and 1,000 plugins; include
deep, wide, sparse, shared-diamond, adversarial branching and hub topologies.
Measure cold/warm plan, p95 under declared load, memory, metadata requests,
affected closure, diagnostics, activation and cleanup. Compare incremental
and full results. Record hardware, fixture distribution and the boundary
between metadata and executable tests. These are candidate qualification tiers,
not verified capacity or fixed SLOs. Establish real numerical budgets from
baseline evidence before promising them.

Maintain this authoring profile with versioned runnable examples and a
short developer checklist in the existing owner documentation. Changes to
public contracts need compatibility assessment, migration notes where
applicable and rejecting cases; update examples with the change. Common
organization guidance belongs in the existing Engineering Quality Standard
and evolution-readiness route; EF owns the installed-extension specifics,
feature owners own semantic contracts and state, and Engineering Foundation
owns reusable development-only checks. No new portal, global registry,
universal SDK, test engine, release train or mandatory runtime is selected.

The incremental qualification effort above the prior A/B/C/D estimate is
provisionally 150–400 production LOC for narrow contract/boundary adapters
and 300–900 test LOC, plus a 200–600 LOC synthetic graph harness only when
the first planner exists. These are planning ranges, not a full solver or
platform budget. Complexity 7/10, target reliability 9/10, confidence 9/10
for the direction; actual reliability and scale remain unqualified. The
larger solver, custom UI isolation and live-replacement profiles keep their
separate owner estimates.

### Cross-owner coherence and authoring acceptance, 2026-12-01

**Status: proposal and critical review of the existing plan before implementation.**
Preserve the owner-confirmed contract-first, headless and non-fork direction.
The following refinements make E0–E6 and the existing A–J programme coherent;
they neither adopt a public SPI nor introduce a second release gate.
[LMU's competitive plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/competitive-extension-implementation-plan.md)
owns the joined author, update, management and competitive measurement journey.
The actual product owners remain responsible for their contracts and state.

#### Progressive profiles without a mandatory framework

Treat authoring/composition, delivery, execution trust, presentation and update
continuity as independent choices, not five cumulative certification tiers.
A plain library can be statically composed, a built-in implementation can be
eligible for replacement, and an installed plugin can require restart rather
than live overlap. An isolated plugin may be static or replaceable. Its trust
profile never follows merely from package layout, language, or update mode.

| Profile decision | Minimum author obligation | Must not become a dependency by default |
| --- | --- | --- |
| Ordinary semantic library | Public contract and ordinary typed implementation | EF artifact tooling, GM, LMU, UI, catalog or product runtime |
| Selected static composition | Explicit provider requirements and the owner's existing composition adapter | Registry, artifact installer, process supervisor or dynamic lifecycle |
| Independently installed artifact | Inert metadata, public contract, verified target and explicit grant requests | Live replacement, a universal renderer or one process per feature |
| Qualified replacement | Owner-supported continuity/state boundary and existing LMU adapter | New author-written update algorithm or provider-specific business logic |
| Selected isolated execution or UI | Narrow transport/presentation adapter and separately qualified placement | Framework, IPC or sandbox implementation in portable contracts |

Keep one semantic implementation for ordinary use and the installed use case.
Do not force private internal helpers through package publication or admission.
A small author example must remain runnable without a product fleet, remote
catalog, production credentials or mandatory UI. Build-time tools may emit
inert metadata from one declared owner fact; verify the emitted result and
avoid requiring authors to transcribe the same semantic declaration into
several independent manifests. Explicitly preserve distinct ownership of
permissions, artifact identity, provider selection and contract compatibility.
A development watch/rebuild route is a separate local trust profile; a local
source change must not be represented as a qualified production artifact.

#### One coherent selected scope, not another global compiler

The four graph domains above stay independent. The product-owned adapter
joins their existing outputs for the selected installation or replacement
scope. Before evaluating candidate code, the Host needs an inspectable,
reproducible basis containing the applicable owner facts below. These are
responsibilities and acceptance conditions, not a new common data schema.

| Fact needed at the seam | Existing authority or mechanism |
| --- | --- |
| Semantic API and compatibility | Contract owner, versioned public exports and actual independent conformance |
| Artifact and required closure | EF verification, selected catalog authority and Host's exact artifact lock |
| Target placement and selected providers | Product Host and GM's validated selected bindings/plan |
| Contributions and configuration | Product/extension-point owner, explicit slot selection, cardinality, order and configuration revision |
| Current policy, grants and state eligibility | Actual product authority and receiver, applicable owner-owned state/schema revision |
| Execution and continuity | Selected runtime/resource owner, original generation/attempt identities and LMU operation evidence |

Keep the selected artifact digests, compatibility result and plan input
identities distinguishable. Bind the applicable facts to the existing Host
preview and expected publication basis, rather than introduce a new global
snapshot store, global transaction, shared mutable graph, or second active
head. Build dependencies explain the packaged closure but are not runtime
provider bindings. Preserve existing EF/GM independence: a consumer adapter
may use both, neither core imports the other to implement this join.

If a required owner fact is absent, unavailable, stale or unsupported, return
the corresponding reason before admitting a new candidate. Re-read the
applicable mutable basis at the existing publication/receiver boundary. A
changed grant, provider choice, contract or state revision must invalidate a
stale preview; do not quietly install a different candidate. An acknowledged
or unknown operation is reconciled under its original identity, not silently
replanned and retried as another effect. Runtime authorization is still
current at the receiver; a valid preview is not a lasting grant.

Affected scope is the closure of actual selected runtime and contribution
relationships under the owner-approved operation, including explicit state or
resource coupling. Do not derive impact from all npm transitive build
dependencies or every available catalog entry. If impact cannot be bounded
soundly, refuse the proposed narrow operation or explicitly select a supported
larger scope. Preserve unrelated D's admitted work, configuration and data.
No extension code belongs in the publication transaction. LMU retains the
complete operation; it does not become an artifact solver or authority store.

#### Compatibility and independent extension authors

Record the minimum supported contract and artifact compatibility profile
before publication. Artifact SemVer, semantic contract revision, Host API,
data schema, configuration and active generation are not one version. Check
behavior with the independently built old consumer, not just TypeScript
assignability or a declaration diff. Define required/optional output and
input evolution at the relevant boundary; keep authorization inputs closed.
Choose a tested compatibility window with the actual owner before promising
support. Do not automatically promise perpetual old versions or side-by-side
runtime copies. A deliberate incompatible revision gets a declared migration
or refusal, not a silent fallback to another provider.

Configure + Add remains the first profile. Configuration has one semantic
owner and explicit precedence among supported sources; do not invent a
cross-plugin settings cascade. For an ordered contribution slot, tie-breaking
is permitted only when the owner defines that order as semantically
interchangeable. Conflicting priorities or constraints otherwise produce
a deterministic diagnostic; installation order cannot settle them. An
optional absence is not the same as a denied capability or failed provider.
A future Decorate/Replace profile still needs an owner-defined behavioral,
failure, authority and lifetime contract, with one explicit selected
replacement and no arbitrary removal or interception.

Use the existing A/B/C/D reference, not new parallel fixtures. Add the
following distinctions to its existing E0–E6 acceptance as applicable:

| Discriminator | Required useful and refusing observation | Owner route |
| --- | --- | --- |
| Independent package use | Contract-only consumer excludes implementation dependencies; ordinary and installed implementations give the same semantic result without private imports | E0/E1/E2 and existing packed author route |
| Independent extensions | B and a separately authored contribution both attach to A; declared order is reproducible, conflict/unsupported revision refuses before evaluation | E2/E3 and Product Host; C remains optional |
| Coherent lock and preview | Satisfiable and incompatible diamond cases, distinct failure reasons; changed provider/contract/configuration or grant invalidates a stale preview without silently choosing another artifact | EF/Host E3, GM public plan, LMU A–C |
| Affected closure | Updating or removing A evaluates actual B/C implications; unrelated D remains useful; previously admitted operations retain their original identity | LMU B–G and product state/resource owners |
| Reuse across presentations | Headless behavior is independently usable; presentation adapters do not own or duplicate business state, grants or replacement | LMU J and actual presentation owner |

Keep the first required subset explicit; do not turn conditional UI,
Decorate/Replace, general solver, or multi-version support into a prerequisite
for a useful static library. Reuse existing negative controls before adding a
new case. No new test framework or universal integration SDK is selected.

#### Ecosystem and governance pressure

The catalog target and the active runtime graph require different capacity
measurements. Install and discovery should touch bounded metadata and the
selected scope; startup and ordinary invocation must not enumerate or resolve
the entire catalog. Keep stable identities, provenance, admission facts and
diagnostics usable when packages, teams and policies evolve independently.
An authority failure is not permission to select a different catalog or
stale grant. Record availability separately from trust/admission.

The current shared Docs Protocol dependency demonstrates why compatible
evolution of qualification infrastructure also deserves attention: a
documentation-only change can depend on a shared authority transition.
Investigate bounded per-repository adoption and explicitly supported
contract/cohort versions with the existing Engineering Foundation/Central
owners. Measure affected repositories, transition lead time and the number of
unrelated eligible releases delayed by a change. This is an owner research
handoff, not authority to alter any current gate, ruleset, receipt or
protected transition. Shared mandatory policy and incompatible transitions
remain subject to their existing qualification.

#### Critical review and completion boundary

Round 1 (structure): the previous five-level author ladder could imply
mandatory layering or conflate containment with replacement. Independent
profiles and explicit contract closure remove that implication. Four graph
outputs can individually be valid but jointly stale; the selected-scope join
and receiver revalidation make the counterexample testable.

Round 2 (interaction and economy): optional absence, authority denial, update
impact, ordering and unknown acknowledgement can produce different valid
outcomes. Keep their meanings distinct; no global override registry, new
package manager, extra lifecycle engine, or speculative solver is justified.
The existing A–J programme and the PF register own implementation and
evidence, respectively. A plan-only change cannot claim improved DX, scale,
security or competitor superiority.

Planning assessment of this direction: reliability target 9/10, confidence
8/10, complexity 7/10. These are engineering judgments, not achieved
availability. Keep existing E0–E6/A–J estimates; the join and its checks are
part of their owner adapters. Inventory any actual missing primitive before
estimating new production code; do not add these review notes as a second
budget. Before stable publication, resolve the applicable OD-003 choices and
show the first independent author/consumer journey with measured friction,
actual admission and useful behavior. If a comparison favors a simpler
implementation, use it instead of preserving an unnecessary layer.

### Intended consumers and acceptance

Before implementation, record concrete scope for Runtime v3, Orchestrator, Platform, a future frontend host and an independent external library consumer as applicable. Use small real seams and independent fixtures, not full applications as incubators. Prove neutral dependency closure and packed imports, different consumer-defined contribution schemas, no execution on discovery, denial before protected effects, generation/custody failure cases, and the chosen replacement profiles. Keep actual adoption separate from intended coverage. Stabilization/publication still requires the accepted independent implementation and conformance floor. Resolve the specific ADR-0015/OD-003 admission delta before production code; do not silently reinterpret immutable decisions or start a competing lifecycle library.

## Structure

### Minimum authoring contract for a representative fixture

The [shared headless plugin and UI design](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/headless-plugins-and-ui.md)
contains the cross-application proposal. Before implementing the selected
fixture, record this contract with its semantic and test-Host owners. Use a
realistic operation, such as reading and conditionally editing a document,
whose outcome can be checked independently of the implementation:

| Contract item | Required declaration or observation |
| --- | --- |
| Semantic ports | Typed inputs, outputs, errors, compatibility and explicit effect boundaries; no UI/container/provider SDK type leakage |
| Dependencies and runtime | Selected runtime profile and actual package/import closure; supported platform and trust constraints |
| Ownership | Which resources are created and owned versus borrowed; who stops admission, drains work and releases each resource |
| Cancellation | Acceptance, cooperative interruption, late completion and physical cleanup remain distinguishable |
| State | Test-Host canonical data, plugin-private state/cache, transient handles and UI/session state have explicit owners and compatibility; production adoption assigns these to the real owners |
| Construction | Inert declarations and no implicit top-level startup; establish custody before evaluating admitted code with effects or acquiring resources |
| Disposal | Idempotence/retry expectations, partial construction failure, cleanup debt, outstanding work and removal consequences |
| Reuse evidence | Isolated packed consumer first; qualify one-artifact portability with that same artifact in independent Hosts, or a shared contract with every actual target build; record later product adoption separately |

Reuse proof for one built core in two Hosts is different from independently
authored conforming implementations of the same public SPI. The latter remains
its separately applicable admission/publication requirement. Neither means that
every ordinary static feature must wait for two complete applications or full
live replacement. Two configurations of one Host also do not prove two-Host
reuse. Products still meet their actual accepted local gates when adopting the
qualified profile.

Optional UI contributions stay outside the headless entry point. A plugin can
provide behavior without UI, or expose a presentation adapter under the Host's
rules. A UI-independent interaction model or declarative contribution is a
proposal to compare with existing frameworks for a concrete task. This plan does
not select a universal DSL, renderer, visual schema, protocol or new SDK.

Reuse the chosen toolkit's widget, accessibility, keyboard and focus behavior;
keep its elements, DOM references and interaction-machine types outside the
portable semantic contract. The [fixture/UI evidence](#fixture-and-ui-evidence-2026-11-24)
compares relevant library boundaries without selecting a dependency.

### Runtime and trust boundaries required from the start

| Target | Initial architectural obligation | Evidence before the corresponding support claim |
| --- | --- | --- |
| Browser | Browser-compatible import/declaration closure; browser-owned presentation/storage; explicit effect authority | The installed behavior artifact executes in a real browser realm, with independently observed results and cleanup; a UI calling Node does not prove this |
| Desktop | Renderer, privileged shell and any plugin process have distinct capabilities and narrow transport contracts | Actual selected shell/OS, sender and argument validation, denied privileged operations, lifecycle and physical process/resource observations |
| Untrusted plugin | Artifact/consent facts remain separate from executable containment; privileged effects pass through the owning authority | Denied filesystem/network/IPC/process effects, relevant resource bounds, revocation at the effect and actual termination under the selected native isolation profile |
| Optional UI | Semantic feature intent remains separate from toolkit state and renderer lifecycle | One task through meaningful independent presentations, required unsupported contributions rejected where negotiated, stale results and action identity preserved, accessible interaction checked |

No transport envelope is needed between ordinary in-process functions merely
because another profile uses IPC. The crossing adapter owns serialization,
protocol compatibility and cancellation transport when there is a real realm,
process or trust boundary. A Worker, signed artifact, `isolated` fixture value
or hidden UI control does not establish containment or authorization.

### Plugin-specific delivery backlog

| Slice | Concrete result and owner | Exit evidence |
| --- | --- | --- |
| Representative fixture and selected profile | Name one useful contribution, its semantic owner, test Hosts, runtime/trust boundaries, grants and state; keep unresolved choices in OD-003 | Reviewed contract, positive/rejecting outcomes and an independent oracle; no application prerequisite or synthetic production certificate |
| Artifact and byte identity | EF profile uses immutable OCI digest, ORAS/Cosign and the actual executable/import closure | Verified and installed bytes agree; tampered or incompatible artifacts fail closed |
| Catalog and distribution | Retain PostgreSQL canonical state, deterministic federation and selected GHCR/Harbor responsibilities | Owning accepted distribution/authentication/revocation fixtures; offline behavior does not invent an authority fallback |
| Installation and grants | Keep installation, activation, contribution visibility and authorization separate | The integrated test Host exercises artifact-to-effect denial, stale consent, revocation and wrong-scope cases using the real selected mechanisms |
| Loading and lifetime | Host owns evaluation, readiness, admission, resource custody and supported execution placement | Failed/late construction, cancellation, outstanding work and cleanup debt remain observable |
| State and removal | Feature/schema/custody owners define migration, rollback compatibility, retention and deletion | Failed/unknown migration, restart and recovery preserve authority and data; ordinary uninstall does not erase user data |
| Portable reuse | A second independent Host integrates the claimed artifact or a separately qualified target build through its own adapter | Shared semantic conformance and each actual artifact; no hidden product or organization dependency; source portability does not prove one binary works everywhere |
| Package admission | Retain a real owner and the applicable ADR-0015 admission basis: second consumer, independent replacement/release lifecycle, deployment/isolation, or a public SPI | Prove the selected package basis; the additional SPI implementation proof applies when a public SPI is claimed |
| Public extension SPI | Apply the separate accepted SPI publication decision | Two independently authored implementations of the same SPI, compatibility and executable conformance before SPI publication |
| Supported live updates | Route shared coordination to Live Module Updates and the selected product authority | Exact accepted profile, state/operation contract and full consumer evidence; static composition does not stand in for it |
| Product adoption | The adopting product supplies its actual state/authority primitives and accepted artifact/profile pins | Product-owned useful behavior, required safety and local admission gates; fixture success is reused only within its proved scope |

This is not a new centralized gate or a declaration that all rows block every
application. Select applicable obligations from existing accepted authority.
For Orchestrator's initial static module foundation, the existing Sandbox
Manifest seam is a concrete candidate; its actual adopted Core/Assembly pins
and owner admission still govern. It is not automatically selected as the
first complete live-update consumer. Other greenfield consumers can qualify
their own scoped static foundation while the broader update work continues.

## Implementation sequence, 2026-11-25

The owner requested detailed implementation phases before uncertain mechanisms
are built, repeated independent critique, and visible open questions without
stopping unrelated assigned work. This sequence is a proposed execution plan,
not acceptance of a public contract, a production Host or an admission successor.
E0–E6 are local planning identifiers, not runtime states or mandatory packages.

**Current entry state:** EF has no production packages. Its private preflight,
protocol models and finite Node fixture are reusable evidence, not an admitted
implementation. Start from the [qualification successor](#qualification-successor-2026-11-25)
and read the existing accepted decisions before changing their subjects.

| Phase | Concrete outcome | Depends on | Work that can continue independently |
| --- | --- | --- | --- |
| E0 | First profile, contribution contract and exact admission delta are recorded with their owners | Existing accepted boundaries and the open choices below | Source inventory, contract examples, fixture design and proposed successor drafting |
| E1 | Qualified package-evidence verification and prepared admission route | E0 acceptance for the scope whose evidence is being prepared | Verifier investigation and negative-case design do not require a production Host |
| E2 | Small neutral contribution/admission core with owner-defined contracts, materialized with its actual admission evidence | E0 contract selection and the E1 verifier; substantive implementation and first catalog entry belong to the same owning change | Two owner-authored contract examples and standalone packaging design |
| E3 | Actual verified artifact/import closure, selected before evaluation | E0 trust route and supported target; E2 facts where needed | Reuse investigation of accepted OCI/ORAS/Cosign mechanisms |
| E4 | Durable installation, enablement and grant integration with real state owners | E0 lifecycle scope; E3 verified identity; actual owner primitives | Inventory missing primitives and prepare their failure/recovery contracts |
| E5 | Useful invocation, supported disable/removal and complete joined-profile qualification | Applicable E2–E4 steps and supported lifetime mechanisms | Independent effect oracles, capability rejection and physical cleanup scenarios |
| E6 | Release/conformance for the exact declared profile; separate stronger profiles and later product adoption | Applicable accepted gates and complete evidence | Browser/Desktop/isolation/UI investigations with their own narrow claims |

These are dependencies of claims, not one serial platform project. Ordinary
libraries and static GM composition do not wait for E1 or E4. A restart-only
profile does not wait for all LMU live-update guarantees; it still proves its
own installation, state, authority and shutdown promises. A claimed full live
update uses the LMU operation rather than extending this plan into a second
update coordinator.

### E0: profile and admission decisions

1. Record one useful qualification capability, its contract owner, independent
   expected result, intended consumer seams and test Hosts. Existing document
   behavior can supply a starting example; add a second independently authored
   contribution schema to expose extensibility. Two Hosts sharing one core are
   not two implementations of a stable SPI.
2. Fill a profile record with runtime/OS, admitted trust, artifact route, invoked
   operation shape, supported restart/update mode, state subjects, authority
   owners, borrowed resources and failure envelope. Mark unsupported operations
   as rejected before evaluation. Do not infer an isolation guarantee from a
   process, Worker, signature or contribution category.
3. Compare the [execution choices in OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#implementation-choices-for-the-next-slice-2026-11-25).
   Select only facts required by this profile. Use LMU's existing Q1–Q7 register
   to reach the owning shared-update decisions; acceptance stays with the
   applicable profile and contract owners. Record the exact dependency rather
   than answering those questions again here.
4. Draft the scoped successor required by ADR-0015/OD-003: affected clauses,
   provisional package/Host scope, semantic owner, materialization basis,
   retained ADR-0011 obligations, qualifying evidence and limits. Separate
   package admission, production Host admission and stable SPI publication.
   Preserve accepted ADR bytes. Only an accepted successor changes a gate.
5. Before dependent production code, record the chosen contract and exact
   supported dependencies in their owning decisions. If a choice remains open,
   name the affected phase and continue only independent work in this table.

**Exit:** a reviewer can identify which guarantee is selected, which authority
accepted it, what the next implementation changes and which counterexample must
fail. A merged plan or a proposed TypeScript signature does not meet this exit.

### E1: package admission and evidence verification

The current [topology checker](../../architecture/checks/package-topology.mjs)
requires `verifyAdmissionEvidence` for a nonempty package catalog, while its CLI
calls `validatePackageTopology({ root })` without that verifier. Empty-catalog
success does not prove readiness to admit the first package. The
[existing overview](overview.md#package-admission) already requires actual
evidence bytes, stable repository identity and publication re-verification.

1. Reuse the existing request builder, receipt matcher, package-admission schema
   and applicable scaffold transaction. Inventory the exact checks already
   owned there before implementing the missing adapter; no parallel gate.
2. Choose a bounded evidence retrieval route under
   [EF-V](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#ef-v-how-package-admission-verifies-evidence). Bind the request
   to the package, admission record digest, selected basis and exact immutable
   evidence. Resolve provider repository IDs; aliases or mirrors do not create
   independent consumers or implementations.
3. Verify referenced bytes and their authenticated source/conformance lineage.
   A matching hash alone does not prove who ran conformance or which source it
   tested. Reject stale source/receipt bindings, unavailable evidence and claimed
   independence not established by the selected basis.
4. Bound accepted locations, redirects, file size and local containment. Keep
   credentials in the retrieving adapter and out of receipts/logs. A network
   failure cannot silently turn on an offline trust path.
5. Connect the verifier through the existing CLI and test the installed command
   with one genuine admitted fixture plus wrong digest, aliased repository,
   source substitution, unsupported basis and unavailable evidence. Preserve
   fail-closed behavior; no flag that bypasses required evidence.
6. New maintained helpers/tests use strict TypeScript 7.0.2+ and the owning source
   mappings. A substantial rewrite of the legacy checker migrates its affected
   code and callers together; a genuinely local bridge must document its exact
   legacy coverage limitation. Do not hide a new verifier inside unchecked JS.

**Exit:** the verifier accepts genuine evidence bound to its exact qualification
subject and rejects each independent invalid case. E1 prepares the route; the
first actual package, its substantive E2 feature, catalog/admission record and
that candidate's evidence are admitted in one owning change. No empty package
lands first. Publication later re-verifies the immutable receipt. This tooling
check is separate from runtime artifact trust and authorizes neither plugin
effects nor a new public SPI by itself.

### E2: contribution and admission core

1. Freeze the selected contribution identity, version/compatibility, required
   versus optional semantics and typed owner validation contract. Keep GM module,
   capability, implementation and graph identities under their existing owner;
   a contribution envelope references them only where the integration needs it.
2. Implement one cohesive neutral feature with meaningful validation and
   diagnostics. Keep OCI clients, product databases, UI and framework types in
   outer adapters, including emitted declarations. Do not create a package or
   empty domain layer for every validation step.
3. Have two contract owners supply different schemas and useful behaviors
   without changing core dispatch logic. Required unknown/incompatible contracts
   refuse before candidate evaluation; optional unsupported contributions follow
   the selected observable omission/refusal contract and gain no effects.
4. Validate untrusted metadata at its receiving boundary through the trusted
   extension-point owner's validator, not executable validation supplied by an
   artifact that has not yet been discovered or admitted. The inner typed
   decision consumes validated facts and identifies their authority/byte/revision
   bindings; it does not accept a consumer's `allowed: true` as a universal grant.
5. Pack the proposed package and compile/run an external consumer using only
   its public entrypoint and declarations. No source-checkout imports,
   organization credentials or mandatory optional-runtime dependencies.

**Exit:** representative owner contracts remain extensible, invalid metadata and
unsupported requirements fail at the intended boundary, and the package exposes
only its admitted feature. Stable SPI publication still needs its independent
implementations and accepted conformance decision.

### E3: artifact identity and authorized loading

1. Reuse the accepted OCI/ORAS/Cosign baseline. Pin the selected actual toolchain,
   registry and target; do not implement another registry or signature engine.
   A direct trusted digest route may qualify without the full catalog service.
   Catalog use additionally retains OD-001 routing and applicable OD-002 security
   parameters; a catalog outage never invents another authority.
2. Bind exact artifact and executable/import closure to target compatibility,
   provenance and the selected trust decision. Verify that installed bytes and
   public resolution match that closure; include dependencies, assets and native
   components when the claimed target executes them. Preserve the binding from
   verified bytes to the exact evaluated target across staging/loading; reject a
   substituted path, mutable content or changed closure rather than reusing an
   earlier verification result for different executable bytes.
3. Keep discovery inert. Before first import/evaluation, verify the selected
   implementation-to-loader binding, scope and applicable current grants, and
   establish an attempt owner for acquisitions and late completion. Revalidate
   mutable decisions at their actual subsequent authority boundaries.
4. Integrate through existing GM composition where selected. Assembly's public
   `createEntryFamily().capture/prepare` already supplies inert declaration/factory
   capture and verified wiring; ordinary prepared entries also support runtime
   selection. Begin with a supported typed wrapper for known contracts. Qualify
   any different execution ABI before claiming generic installable support.
5. Exercise tampered closure, substituted loader, wrong publisher/scope,
   incompatible required contract and revocation before evaluation. A rejecting
   result must correspond to no candidate evaluation or protected effect at the
   boundary being claimed.

**Exit:** the actual selected artifact mechanism reaches an authorized executable
through supported public contracts. The finite local npm fixture is retained as
a smaller control; it is not relabelled signed OCI qualification.

### E4: durable installation and owner state

1. Identify the existing owner implementation for each required primitive:
   durable installation records, enablement, grants, expected-revision mutations,
   effect fencing and restart recovery. Record absent primitives as separately
   owned implementation work with a bounded estimate. An adapter budget cannot
   include them implicitly; EF does not become a second canonical product store.
2. Model artifact installation, contribution installation, visibility,
   enablement, grant and runtime generation as distinct facts. Use the applicable
   ADR-0011 identity and fence rules; a static built-in does not receive fictional
   artifact identities merely to share this path.
3. Define the authority transaction and effect boundaries for install, enable,
   disable and uninstall. Record intent before applicable effects, use exact
   expected revisions and preserve the original operation identity through an
   unknown result. Extension code and external effects run outside transactions.
4. On restart, reconcile actual records/effects before routing work. Do not
   revive a disabled/removed installation or expired/revoked grant from cached
   metadata. Concurrent operations either observe the canonical winning revision
   or retain a conflict/unknown result; tests must not use a local mutex as proof
   for a claimed cross-process authority.
5. Keep canonical user data, plugin-private state, caches and transient handles
   separate. Ordinary uninstall preserves user data. Supported private-state
   migration, detach, export, transfer or deletion invokes its actual custody
   authority and exact attachment; unsupported operations fail closed. Uncertain
   effects and retained users prevent unsupported terminal/deletion claims.

**Exit:** the chosen installation survives the declared restart envelope with
correct enablement/grants and data ownership, including crash boundaries and
conflicting operations it promises. A successful package-manager install is not
this exit. Each combined ADR-0011 profile also proves its cross-profile joins.

### E5: invocation, disable and removal

1. Run one useful contribution through the installed public entrypoint and real
   Host receiver. Observe canonical state/effects and receipts independently;
   verify stale revision, wrong scope and revoked authority at the real effect.
2. For supported asynchronous calls/streams, establish atomic selection and
   retention for the complete operation, including reentrancy and continuation
   after `await`. Reuse a qualified owner mechanism. `beginCall` on an already
   chosen generation or a count of outstanding promises is not the whole
   guarantee. Do not import/copy GM's private lifecycle candidate to fill a gap.
3. Apply the selected ordinary-disable and emergency-revocation policies to new,
   prepared and already admitted work. A deadline stops waiting only; forced
   interruption requires its actual supported execution owner and evidence.
   Record re-enable behavior explicitly; a fresh invocation does not establish
   whether older prepared work may resume.
4. Retire exact owned instances and the affected dependency closure under the
   selected profile. Preserve unrelated sibling installations and borrowed
   providers. Retain the original cleanup completion and debt; a second close
   call or an empty listener counter cannot certify physical release. Before
   deleting artifact bytes, check actual runtime, history, old-client and other
   applicable retention owners. Removal from routing does not release their
   holds; the profile records who can release each hold and under which policy.
5. Use LMU for a claimed complete update operation. EF contributes artifact and
   admission facts; Host owners retain authority/state; existing resource and
   executor owners retain cleanup/stop. Do not copy LMU transitions into each
   product adapter or into this qualification Host.
6. Prove a positive effect and separately break a real grant, revision or cleanup
   control so an independent oracle detects the resulting violation. Add cases
   because they distinguish the declared contract, not to repeat implementation
   branches. Preserve exact source, artifact and environment receipts.

**Exit:** install/invoke/disable/uninstall and any selected update mode have actual
positive and rejecting observations, truthful pending/unknown/debt results and
correct retained state. Whole-operation LMU qualification remains its own
evidence row even when the integrated fixture exercises both libraries.

### E6: release, stronger profiles and adoption

1. Verify root-only packed imports/declarations, real dependency closure, strict
   compiler coverage and applicable repository/package gates on the reviewed
   source. Promotion requires the accepted package/public-SPI route; no stable
   SPI claim from two Hosts that share one implementation.
2. Run the claimed independent Host/target conformance. Reusing one artifact and
   sharing a semantic contract across different builds are distinct claims.
   Retain every actual artifact and its source/toolchain identity.
3. For Browser, Desktop or untrusted support, select the concrete mechanism and
   execute the [native obligations](#runtime-and-trust-boundaries-required-from-the-start).
   Observe privileged IPC denial, allowed/forbidden effects, resource limits and
   stop/recovery where promised. These targets constrain design now; unfinished
   stronger profiles do not invalidate a narrower correctly labelled result.
4. Add a UI adapter only for a useful interaction requiring it. Reuse the
   selected library's widget/accessibility behavior and qualify presentation
   separately from headless behavior; no universal schema/renderer follows.
5. An adopting product then records its own actual authority/state integration,
   approved artifact pins and useful behavior. Foundation proof does not publish
   a product's decision or certify its production deployment.

### Estimates and review checkpoints

The November 25 estimates below are engineering judgments for one bounded
neutral core, not a measured line count or the cost of the whole plugin platform. P is
handwritten production/integration code; T is tests/fixtures. Do not add
overlapping phase budgets or count moved research code as newly implemented
production behavior. Generated, vendored and documentation lines are excluded.

| Scope | P estimate | T estimate | Engineer-days and prerequisites |
| --- | --- | --- | --- |
| Neutral contribution/admission core | 2,000–4,000 | Included in the joint 4,000–8,000 below | Included in the conditional joint range below; selected E0 contracts |
| One artifact adapter and trusted Host wiring | 1,000–3,000 | Joint core/integration qualification: 4,000–8,000 | Joint core, wiring, focused review and package delivery: 25–50 days for one experienced engineer, assuming an already qualified E1 verifier and owner primitives; creating those missing mechanisms is excluded |
| Missing durable installation, authority, custody and recovery primitives | Not yet responsibly fixed | Not yet responsibly fixed | Inventory and a scoped owner estimate at E4; never hidden in the adapter allowance |
| E1 evidence-verifier investigation | 0 | See EF-V option ranges in OD-003 | A bounded route comparison; production verifier cost follows selected provenance/receipt contract |
| Complete live-update operation | Owned by LMU's current plan | Owned by LMU | Separate shared implementation; no duplicate EF update-engine budget |
| Desktop, isolation, broader custody or UI profile | Estimate after the discriminating mechanism investigation | Profile-specific | Native packaging, infrastructure, operations and maintenance are separate costs |

For the declared neutral-core scope, confidence in direction U=8/10, expected
reliability within that scope N=8/10, and complexity C=6/10; estimate confidence
is 3/10 until E0 and missing owner primitives are resolved. These are ordinal
judgments, not availability or readiness percentages. Narrower profiles are not
therefore generally safer than profiles covering a wider threat/failure model.

Review the contract/phase packet first from ownership/FMS/DDD, safety/recovery,
and integration/packaging perspectives. Revise concrete findings, then have an
independent second round challenge the revised joins and estimates. During
implementation, review each coherent phase against its exit evidence and retain
unresolved findings with severity, source and affected claim. Repeat affected
review after fixes until no critical finding remains; do not invent approvals
or rerun unchanged campaigns merely to increase a round count.

For each handoff, record the exact source, selected/open decisions, current phase,
changed files, validated observations, retained failures and next executable
step. Useful checkpoints are committed and pushed immediately. Documentation
delivery follows actual repository protections; pending CI is not success, and
prose-only planning does not require new runtime test machinery.

## Evidence and rejecting controls

Keep mechanism probes, integrated representative fixtures, public package
availability, SPI conformance and product adoption distinct. The
[existing-evidence audit](#existing-fixtures-and-the-missing-bridge)
identifies reusable controls and the missing artifact-to-effect integration.
Do not implement another lifecycle algorithm in a test Host to fill that gap.

Specify expected results and effect/receipt ledgers independently of the code
under test. Include a deliberately broken grant, fencing or cleanup control
that the corresponding oracle rejects. Fresh namespaces, state roots, ports
and browser contexts isolate cases; explicit barriers and concrete owned
resource observations establish reset. A finally block or empty counter alone
does not establish cleanup. Retain failed inputs/results and exact source,
package, lock, compiler, runtime, browser/shell and OS identities.

Use the ordinary library path where no plugin mechanism is required. For a
plugin claim, the representative fixture must traverse the actual selected
verification, admission, installation, invocation and supported removal path.
Production implementation of a changed EF package/Host boundary still requires
the specific admission reconciliation recorded in OD-003; this plan does not
authorize it implicitly. Historical evidence and accepted ADR bytes stay fixed.

## Scoped authoring qualification, 2026-11-26

The [scoped owner decision](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#scoped-authoring-profile-2026-11-26)
selects exact revision matching for this TEST profile under the reviewed
[modular authoring plan](https://github.com/agent-teams-ai/live-module-updates/blob/e47f192c955fd196280ad226eab8faef9a3b858f/docs/plans/module-authoring-implementation-plan.md).
The repository still has no production EF package. E0/E2 receive concrete
contract evidence; E1 and the production delivery sequence remain necessary.

[Contribution compatibility](../../tests/qualification/contribution-compatibility.ts)
is a pure, separately governed TypeScript qualification boundary. It knows only
the inert envelope, trusted owner predicates and exact revision agreement.
Text and numeric-range schemas in the
[qualification tests](../../tests/qualification/contribution-compatibility.test.ts)
extend it without changing its implementation or adding core categories. These
are two schemas in one TEST suite, not independently authored public-SPI
implementations.

The selected carrier allows 1–64 descriptors, plain JSON data with finite
numbers, depth at most 16, at most 2,048 visited values and 65,536 UTF-16 code
units across keys and strings. Contract identifiers require a namespace; owner
revisions are positive safe integers. Accessors, executable values, cycles,
exotic objects and unknown envelope fields reject. These are local qualification
bounds, not a universal schema, wire format or hostile-code containment claim.
Unsupported optional payloads receive only carrier validation because their
semantics are unknown. Valid supported data remains detached and frozen.

The existing [packed consumer](../../tests/qualification/spikes.test.ts) now
matches metadata before installation or public import. Unknown or mismatched
required entries, a late invalid entry, an invalid supported optional payload
and duplicate identities leave the installed package and Host effect file
absent. An unsupported optional entry is explicitly omitted while the supported
contribution follows the existing real pack/install/import/file-effect path.
The original artifact digest, scope, revision, live grant, disable, removal and
retained owner-data controls remain in that same test.

The matcher does not replace `contribution-admission-candidate.ts`: the latter's
five-category vocabulary belongs to its historical TEST Host policy. Matching
does not authorize a contribution; its selected payload still passes that
Host's admission and actual receiver checks. LMU's maintained authoring example
owns semantic feature ports and ordinary GM composition independently. Sharing a
production EF adapter requires its own admitted contract and evidence.

Reproduce the focused evidence with `pnpm qualification:typecheck`,
`node --test tests/qualification/contribution-compatibility.test.ts`,
`pnpm qualification:packed-consumer:check` and
`pnpm architecture:source-dependencies:check`. The existing source-boundary
harness also rejects real platform imports in both implementation and type
edges of the new matcher. The small fixture-list and case-table extension keeps
that existing installed-checker route; no parallel checker or legacy harness
migration is introduced. Full repository gates retain their normal scope.

## Qualification successor, 2026-11-25

Source review: EF `86c01a976792eed78a3ad8b8bdc350c7c8f7884f`, GM
`330c28dbea1a3de812d3aee5ddb71ef829dee347`, LMU
`6083e89ba7781b12571a102d273058052ad94148`. The package catalog remains empty.
This current entry point supersedes the dated gap summary below only to the
extent of these new observations; historical inputs and receipts stay unchanged.

| Delivered evidence | Exact useful result | Remaining boundary |
| --- | --- | --- |
| [EF #66](https://github.com/agent-teams-ai/extension-foundation/pull/66), merged `bf050098f4ef87c67d09f96d8b4d146159939574` | Actual pack/install/public import reaches a Host-owned file effect; stale/revoked and disabled cases reject; a deliberately broken live-grant check produces a forbidden write detected independently; uninstall removes public resolution while owner data remains | Trusted cooperative Node, one Host, finite receiver and fixed local closure; not signed OCI trust, durable product-host installation, arbitrary closures, hostile containment or a complete LMU operation |
| [EF #64](https://github.com/agent-teams-ai/extension-foundation/pull/64), merged `86c01a976792eed78a3ad8b8bdc350c7c8f7884f` | Shared protocol runtime/declaration have a separate source boundary; installed-command negative controls reject platform imports, opaque dynamic dependencies and type leakage while Host adapters retain their platform allowance | Dependency-boundary enforcement; not strict TypeScript qualification of the legacy JS harness or runtime isolation |
| [LMU #3](https://github.com/agent-teams-ai/live-module-updates/pull/3), merged `6083e89ba7781b12571a102d273058052ad94148` | Six named tests on actual Node/Chromium strengthen installed-byte binding, state/receipt integrity, delayed dispatch after revocation and all four browser cleanup handlers, including independent rejecting controls | Portable document behavior through two independent Hosts; no A-to-B update operation, EF production admission or Desktop/isolation claim |

EF's actual-main [qualification run](https://github.com/agent-teams-ai/extension-foundation/actions/runs/45516144384/job/138875952992)
at `bf050098` recorded 239 passed and zero failed/skipped/cancelled. LMU's
actual-main [run](https://github.com/agent-teams-ai/live-module-updates/actions/runs/45518777341/job/138884992384)
at `6083e89b` recorded six named tests passed with no failures/skips. Counts
describe those exact runs, not a new run on this documentation change. Positive
Host executions and negative controls inside a named test are not extra named
tests. EF re-enable exercised a fresh invocation; it did not choose resurrection
semantics for previously prepared work.

**Remaining bridge:** qualify the actual E3 artifact mechanism and E4 durable
installation/authority primitives through E5 useful behavior and the supported
removal path. Add another independently wired Host only for the corresponding
reuse claim. The finite EF #66 result is a completed part of that bridge, not
proof that all production Host obligations or public-SPI gates are closed.

GM already supplies public inert capture/preparation through
[Assembly's neutral bridge](https://github.com/agent-teams-ai/get-modular/blob/330c28dbea1a3de812d3aee5ddb71ef829dee347/docs/decisions/0043-plan-optional-native-effect-composition.md).
Use that existing owner before proposing another generic admission/compiler API.
The lifecycle candidate remains
[private and without a release claim](https://github.com/agent-teams-ai/get-modular/blob/330c28dbea1a3de812d3aee5ddb71ef829dee347/packages/lifecycle-kernel/README.md).
Public Resources already joins its current close flight; preserving that
original completion and exact ownership in the selected profile is integration
work, not evidence that a second cleanup mechanism is missing.

## Fixture and UI evidence, 2026-11-24

This is a bounded source audit against EF commit
[`5ee8a788`](https://github.com/agent-teams-ai/extension-foundation/tree/5ee8a788935c885fac075a5860a0217cf420b4d7)
and the linked immutable LMU qualification source. It records current design
inputs and observed limits, not a new production runtime, public SPI or UI
dependency. Historical research packets and accepted ADRs remain unchanged.

### Existing fixtures and the missing bridge

| Existing evidence | Useful result to reuse | Limit of the result |
| --- | --- | --- |
| [Contribution admission candidate](../../tests/qualification/contribution-admission-candidate.ts) and [its tests](../../tests/qualification/contribution-admission-candidate.test.ts) | Pure preflight over supplied artifact, installation, binding, grant, placement and custody facts; negative admission cases | It does not load code or enforce effects. Its fixed contribution-kind list and `isolated` input are fixture choices, not an approved universal schema or operating sandbox |
| [Packed extension consumer E2E](../research/packed-extension-consumer-e2e-2026-11-05.md) | A real discovery use case integrated through packed public contracts and disposable composition | It does not establish production plugin installation, authorization or a complete Host; retain the recorded failed attempts and exact experiment scope |
| [Universal-system spikes](../qualification/universal-module-extension-system/spike-results.md) | Browser Worker, Node Worker and child-process transport/handshake observations | Transport across a realm or process is not containment, a Desktop profile or a complete plugin lifecycle |
| [Protocol oracle](../../tests/qualification/dogfooding-protocol-oracle.ts), [reducer](../../tests/qualification/dogfooding-protocol-reducer.ts) and [scenarios](../../tests/qualification/dogfooding-protocol.test.ts) | Separately expressed expected protocol behavior and implementation transitions | The model needs real owner receipts and native effects before it can qualify a production authority or physical lifecycle |
| [Boundary/failure experiments](../research/plugin-boundary-and-failure-experiments.md) and [Worker replacement study](../research/worker-adapter-replacement-experiment.md) | Closure, path substitution, task ownership, cleanup debt and stop observations | The bounded experiments do not establish arbitrary-descendant cleanup, every platform or hostile-code containment |
| [LMU portable document fixture](https://github.com/agent-teams-ai/live-module-updates/tree/c5f6ed8b75c490785679de7e813f54901ee4e3b0/tests/qualification/portable-document) | One packed behavior core executes through public imports in independently wired Node and browser Hosts; conditional edits, revocation, reset and a deliberate listener-cleanup defect have observable outcomes | This is an ordinary-library portability slice, not GM composition, EF admission/install/remove, Desktop isolation, a public extension SPI or the complete LMU update operation |

The LMU [hosted run](https://github.com/agent-teams-ai/live-module-updates/actions/runs/45487365519)
at exact source `c5f6ed8b75c490785679de7e813f54901ee4e3b0` recorded
**Q1–Q3: 3 passed, 0 failed, skipped or cancelled** in
[job 138776212003](https://github.com/agent-teams-ai/live-module-updates/actions/runs/45487365519/job/138776212003).
The browser was Chrome Headless Shell 159.0.8154.6, Playwright Chromium build
1255, under Playwright 1.65.1; the runner used Node 24.22.3, pnpm 11.25.0
and TypeScript 7.0.2. The retained
[artifact 14965145969](https://github.com/agent-teams-ai/live-module-updates/actions/runs/45487365519/artifacts/14965145969)
archive SHA-256 is
`1bfbbbac4098e35317b9c901a75578cbd4f01865b3e0d68be9f5ad0b731d44ef`.
This is observed native-browser evidence, independent of the earlier local
browser-download failure. The exact source and artifact identify the proof;
the fixture-first delivery successor is retained at LMU merge
[`9c9952ad`](https://github.com/agent-teams-ai/live-module-updates/commit/9c9952ad1edac0c773921e6aa3db73777ce04c10).
Its delivery plan remains proposed; this result does not qualify the complete
update operation.

The portable core validates input and expresses the conditional-edit use case.
Each test Host owns canonical state, final permission/revision checks, receipts
and its actual resources. The Node Host uses a temporary file; the browser Host
uses browser storage and DOM interaction. Reuse of the same built core across
these Hosts is distinct from independently authored implementations of a public
SPI. Its cleanup mutation detects a retained listener even when a closed-state
guard prevents a write; this is stronger than checking only the final document.

**Next EF integration gap:** select a representative contribution and traverse
the actual chosen artifact verification, admission, installation, invocation,
disable and removal mechanisms in independently wired test Hosts. Observe
protected effects and their denials independently. A pure preflight returning
`allowed`, a package install or a model transition cannot close this bridge.
Use the qualified shared lifecycle mechanisms when that profile needs them;
do not recreate a lifecycle implementation inside the fixture.
The exact production package/Host admission delta remains in OD-003.

### UI library boundaries

Official documentation was inspected on 2026-11-24. These are library-boundary
observations, not a dependency selection, compatibility certification or
benchmark. Each row distinguishes the library's reuse boundary from ours.

| Library and primary source | Documented boundary | Consequence for the proposed architecture |
| --- | --- | --- |
| [Radix Primitives](https://www.radix-ui.com/primitives/docs/overview/introduction) and [getting started](https://www.radix-ui.com/primitives/docs/overview/getting-started) | Unstyled accessible primitives with React component examples and focus/keyboard behavior | A React presentation adapter can reuse the primitives; unstyled components do not by themselves create a framework-neutral business contract |
| [React Aria](https://react-aria.adobe.com/getting-started) | Unstyled React components corresponding to DOM elements, with composition and interaction behavior | Keep React components and DOM lifecycle in the presentation adapter; portability of the semantic feature is a separate property |
| [Zag introduction](https://zagjs.com/overview/introduction) and [framework adapters](https://zagjs.com/guides/framework-adapters) | Framework-independent interaction state machines are connected to reactivity, DOM and lifecycle through adapters | Reuse that interaction layer where suitable; do not rebuild its interpreter or expose toolkit machine types as the portable business API |
| [Ark UI overview](https://ark-ui.com/docs/overview/about) | Components use Zag machines and provide framework adapters while still interacting with the DOM | Multiple frontend adapters are useful evidence for a UI seam; they do not establish server execution of widgets or runtime isolation |

The design inference is to keep four properties separate: styling freedom,
reuse of interaction behavior across frontend frameworks, portability of
business behavior, and containment of untrusted code. None implies the others.

A feature core can own its domain/application rules and narrow semantic ports;
the Host retains its canonical state and effect authority. A presentation
adapter owns toolkit state, focus, elements, subscriptions and renderer cleanup.
Keep drafts, action identity and stale-result handling explicit at the seam.
Start a fixture with simple native controls if that is sufficient to exercise
the contract; require a particular toolkit only when its integration is the
claim under test. Compare a meaningful task in independent presentations before
publishing a broader UI portability claim. No four-library implementation,
universal widget engine or declarative UI language is required by this plan.

### Runtime and trust source observations

| Primary source | Observation | Design consequence |
| --- | --- | --- |
| [Browser Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) | Workers execute in a different global context and can use network APIs | A Worker realm alone does not prove network denial or an untrusted-plugin sandbox; specify the allowed effects and actual enforcement |
| [Node Worker options](https://nodejs.org/api/worker_threads.html#new-workerfilename-options) | Worker resource limits cover the JavaScript engine, exclude external data such as ArrayBuffers, and do not prevent a global out-of-memory abort | Process/resource guarantees need their own native test and selected resource boundary; an input limit is not a complete containment proof |
| [Electron process sandbox](https://www.electronjs.org/docs/latest/tutorial/sandbox) | Sandboxed renderers have different capabilities from privileged processes, and preload code remains a sensitive bridge | Select the Desktop placement and privileged broker deliberately; validate the chosen shell's real sender/effect/lifecycle behavior |
| [Electron context isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation) | Context isolation alone does not make unrestricted IPC exposure safe; the guide recommends narrow methods with argument filtering | Expose purpose-specific operations through the broker and recheck authority at the effect; hiding a control is not authorization |

These observations motivate boundaries, not selection of Electron or a specific
sandbox. The production shell, native isolation mechanism, resource budget,
interruption behavior and state guarantees remain explicit decisions. Record each
selected profile's actual positive and rejecting evidence. A Browser result
does not certify Desktop, and a trusted in-process result does not certify an
untrusted third-party plugin.

### Remaining decisions and proof scope

A fixture contract must say which negative cases apply. Missing capabilities,
revision negotiation, partial asynchronous setup or physical termination require
tests when the selected contract promises them; a pure synchronous library
should not acquire invented runtime services to satisfy an unrelated profile.
Keep useful operation, effect denial, independent oracle and owned-resource
cleanup testable for the actual chosen scope.

The open choices are the first representative EF contribution/integration,
selected execution and isolation profiles, any UI toolkit adapter worth proving,
and the exact retained production admission successor. The architectural
direction is already set: prepare the foundation before applications, keep
authority with its owner, reuse neutral mechanisms and qualify each claimed
boundary. Neither this audit nor the LMU portability result resolves the
remaining production SPI, hostile-plugin, Desktop or full update obligations.

## Operational implications

Artifact, installation and plugin-private-state custody must remain separate
from the product's canonical domain state, transaction and migration effects.
Name one writer and authority per state subject. EF vocabulary or a library
operation record cannot become a second product state store. Execute extension
code outside product database transactions and recheck mutable authority where
the real effect occurs.

Distinguish disable, uninstall, generation retirement and deletion of user data.
State lineage, schema compatibility, artifact retention and supported rollback
need their owners' receipts. A prior version may still be retained for active
work, history or old clients. Abort and timeout do not prove process termination,
completed writes or released resources. Preserve uncertain effects and cleanup
debt rather than returning a misleading single success flag.

The accepted [extension model](extension-model.md) and conditional production
Host floor remain authoritative. Ordinary libraries, static Pure DI and inert
module declarations do not acquire the whole operational Host profile merely
through this document. Conversely, an actual admitted production extension Host
cannot replace its required evidence with this planning table or a toy preflight.

Keep reports explicit about design, implementation, release and consumer
qualification. Use immutable source identities for proof and maintained routes
for navigation. The [November 23 audit](../research/live-extension-documentation-audit-2026-11-23.md)
is retained historical evidence. New constraints or observations belong in a
dated successor or the owning open decision; accepted ADRs and sealed packets
are not silently rewritten.

## Related decisions

- [ADR-0001: product-neutral ownership](../decisions/0001-product-neutral-extension-foundation-boundary.md).
- [ADR-0002: OCI, ORAS and Cosign](../decisions/0002-oci-oras-and-cosign-distribution-baseline.md).
- [ADR-0003: canonical catalog state](../decisions/0003-postgresql-canonical-catalog-state-and-signed-snapshots.md) and [ADR-0004: federation](../decisions/0004-deterministic-catalog-federation-and-namespace-authority.md).
- [ADR-0011: admitted Host safety floor](../decisions/0011-extension-admission-custody-and-retirement-closure.md).
- [ADR-0014: product declarations and generations](../decisions/0014-product-local-module-authoring-composition-and-generation-guardrails.md).
- [ADR-0015: independent composition and admission](../decisions/0015-authorize-get-modular-semantic-extraction.md).
- [OD-003: unresolved Host, SPI and migration choices](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md).
