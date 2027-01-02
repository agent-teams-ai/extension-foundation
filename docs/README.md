---
id: docs.index
type: index
status: active
owner: architecture
summary: Entry point for Extension Foundation architecture, decisions, and unresolved questions.
code_anchors:
  - enforcement: required
    pattern: architecture/foundation/docs-protocol.yaml
---

# Documentation

**Local authoring execution:** [Plugin authoring plan](plans/plugin-authoring.md) sequences the synthetic local plugin, independent extension, Host and UI work.

**Start by task:** [Current plugin work and evidence](architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
owns the EF completion ledger and remaining contracts. Its
[accepted-plan coverage](architecture/plugin-delivery-plan.md#accepted-plan-coverage)
maps the A/E/C/P phases to current implementations, qualification and the actual
owner of later work. Use the
[authoring and qualification route](../packages/README.md#authoring-and-qualification-route)
for package selection and disposable consumer commands. The
[Live Extension System Map](architecture/live-extension-system-map.md) routes
the wider module/plugin/update relationships. The maintained LMU
[foundation delivery plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/foundation-delivery-plan.md)
and [usage and ownership guide](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/cooperative-operation-usage.md)
own its separate operation work and actual supported profiles. Current navigation
does not replace the exact source pins in historical evidence.

**Delivered private profile:** [PR #87](https://github.com/agent-teams-ai/extension-foundation/pull/87)
merged the five private packages under ADR-0016 and ADR-0017;
[PR #88](https://github.com/agent-teams-ai/extension-foundation/pull/88) delivered
the catalog URL and solver-limit corrections plus installed portable browser
qualification. Its [resulting-main verification](https://github.com/agent-teams-ai/extension-foundation/pull/88#issuecomment-7639117131)
records actual package, runtime and cleanup checks. The current plan owns later
changes and their evidence; this profile is not public publication or product
Host adoption. The [November 27 checkpoint](architecture/live-extension-system-map.md#qualified-implementation-checkpoint-2026-11-27)
preserves the original package pair and combined EF-to-LMU receipt as history.

**Product priority:** [live application evolution](open-decisions/OD-003-module-runtime-and-public-spi-choices.md#owner-prioritized-live-application-platform-vision-2026-11-18)
through live logic changes, persistent/shareable plugins and manageable built-in
features. Read this owner vision before choosing new module boundaries.

**Plugin platform plans, 2026-12-25, proposed:** the
[platform overview](architecture/plugin-platform/README.md) gives the outcome, owners
and order of work. Its parts are
[contract, Host and data](architecture/plugin-platform/contract-host-and-data.md),
[manifest, package and catalog](architecture/plugin-platform/manifest-package-and-catalog.md),
[needs, permissions and commands](architecture/plugin-platform/needs-permissions-and-commands.md),
[interface and places](architecture/plugin-platform/interface-and-places.md),
[execution and isolation](architecture/plugin-platform/execution-and-isolation.md),
[releases](architecture/plugin-platform/releases.md),
[author and agent tools](architecture/plugin-platform/author-and-agent-tools.md) and
[fixtures and end-to-end checks](architecture/plugin-platform/fixtures-and-end-to-end.md).

Read by responsibility:

| Concern | Document |
| --- | --- |
| Author owner-defined contribution contracts | [Core package guide](../packages/core/README.md) |
| Install released packages in a consumer project | [Consumer project](architecture/consumer-project.md) |
| Change persistent plugin data and check a release | [Changing Stored Data](architecture/changing-stored-data.md) |
| Migrate generated plugin contracts and owner references | [Generated contract migration](architecture/generated-contract-migration.md) |
| Verify a signed artifact and bind its exports to a Host contract | [Node artifact guide](../packages/node-artifact/README.md) |
| Select one catalog authority and admit portable snapshot facts | [Catalog guide](../packages/catalog/README.md) |
| Verify connected or offline catalog metadata with strict expiry | [Node catalog guide](../packages/node-catalog/README.md) |
| Plan exact artifact dependencies with caller-owned WASM | [Artifact planner guide](../packages/artifact-planner/README.md) |
| Inspect current package qualification and remaining work | [Current plugin evidence](architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence) |
| Inspect the original pair's qualification and tooling-transition history | [Packaged Foundation Qualification 2026-11-26](research/packaged-foundation-qualification-2026-11-26.md) |
| Plan plugin artifacts, trust, installation, host adoption and public-SPI proof | [Plugin Delivery Plan](architecture/plugin-delivery-plan.md) |
| Qualify the shared foundation before applications and compare UI boundaries | [Fixture and UI evidence, 2026-11-24](architecture/plugin-delivery-plan.md#fixture-and-ui-evidence-2026-11-24) |
| Start a static application using existing admitted modules | [Get Modular consumer quickstart](https://github.com/agent-teams-ai/get-modular/blob/main/docs/guides/consumer-quickstart.md), then the consumer's accepted pins and local gate |
| Define portable behavior and optional presentation | [Headless plugins and UI proposal](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/headless-plugins-and-ui.md) |
| Use the implemented cooperative operation and coordinate the shared work | [LMU usage contract](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/cooperative-operation-usage.md) and [foundation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/foundation-delivery-plan.md) |
| Current module/plugin/live-update direction and implementation owners | [Live Extension System Map](architecture/live-extension-system-map.md) |
| November 23 operation design and its original evidence | [Live Module Update Operation](architecture/live-module-update-operation.md), retained design snapshot |
| Install, update or release the five npm packages; verified compatible versions | [Package releases](architecture/package-releases.md) and [ADR-0020](decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md) |
| Product boundary and topology | [Architecture overview](architecture/overview.md) |
| Feature ownership, standard identity and scoped checks | [Feature Module Standard Profile](architecture/feature-module-standard-profile.md) |
| Extension terminology and ownership | [Extension model](architecture/extension-model.md) |
| Proposed module-system dogfooding boundary | [Module System Dogfooding](architecture/module-system-dogfooding.md) |
| Module and plugin safety rules | [ADR-0011](decisions/0011-extension-admission-custody-and-retirement-closure.md) is the accepted cumulative safety floor for explicitly admitted product-owned production extension host profiles; static composition and Get Modular remain outside its operational scope |
| Product declaration instances and host adoption | [ADR-0014](decisions/0014-product-local-module-authoring-composition-and-generation-guardrails.md) governs colocation, product-owned capability payloads, literal loaders, desired-profile revisions, and host generations; neutral declaration grammar and validation come from Get Modular |
| Product-neutral module composition | [Get Modular repository](https://github.com/agent-teams-ai/get-modular), its [accepted bootstrap system boundary](https://github.com/agent-teams-ai/get-modular/blob/c0df3df08528480359a083daef980a90217884ff/docs/architecture/system-boundary.md), and [exact provenance map](https://github.com/agent-teams-ai/get-modular/blob/c0df3df08528480359a083daef980a90217884ff/docs/provenance/source-map.yaml); [ADR-0015](decisions/0015-authorize-get-modular-semantic-extraction.md) authorizes independent Get Modular 0.x without admitting an Extension Foundation runtime or public plugin SPI |
| Unresolved extension host, public SPI, invocation, and state-migration choices | [OD-003](open-decisions/OD-003-module-runtime-and-public-spi-choices.md) |
| Catalog state, federation, and trust | [ADR-0003](decisions/0003-postgresql-canonical-catalog-state-and-signed-snapshots.md), [ADR-0004](decisions/0004-deterministic-catalog-federation-and-namespace-authority.md), and [ADR-0005](decisions/0005-catalog-trust-and-moderation-boundaries.md) |
| Accepted decisions | [ADR index](decisions/README.md) |
| Unresolved decisions | [Open decision index](open-decisions/README.md) |
| Dependency qualification evidence | [Qualification index](qualification/README.md) |

## Plugin system research

- [Plugin Author Contracts and Independent Development](research/plugin-author-contracts-and-independent-development.md)

These source-backed references preserve evidence and design recommendations.
Use the task routes above for current delivery, then follow the dated source
cohort relevant to a decision. Historical observations and archived packets are
not rewritten as current qualification. Research does not accept a runtime,
publish a package, or replace an approved ADR.

- [Packaged Foundation Qualification 2026-11-26](research/packaged-foundation-qualification-2026-11-26.md)
- [Plugin System Research Reference](research/plugin-system-research-reference.md)
- [Fixture and UI evidence, 2026-11-24](architecture/plugin-delivery-plan.md#fixture-and-ui-evidence-2026-11-24), current bounded successor in the owning delivery plan
- [Live Module Update Design Validation 2026-11-23](research/live-module-update-design-validation-2026-11-23.md)
- [Live Extension Documentation Audit 2026-11-23](research/live-extension-documentation-audit-2026-11-23.md)
- [Live Update Ready Stack Comparison 2026-11-23](research/live-update-ready-stack-comparison-2026-11-23.md)
- [Live Update Value Competition and Implementation Size 2026-11-22](research/live-update-value-competition-and-implementation-size-2026-11-22.md)
- [Module Federation Update Boundaries and Architecture Options 2026-11-22](research/module-federation-update-boundaries-and-architecture-options-2026-11-22.md)
- [Live Update Reliability and Industry Evidence 2026-11-22](research/live-update-reliability-and-industry-evidence-2026-11-22.md)
- [Standalone Live Plugin Library Blueprint 2026-11-22](research/standalone-live-plugin-library-blueprint-2026-11-22.md)
- [Reuse First Live Plugin Updates 2026-11-22](research/reuse-first-live-plugin-updates-2026-11-22.md)
- [Live Update Policies and Portable Runtimes 2026-11-21](research/live-update-policies-and-portable-runtimes-2026-11-21.md)
- [Live Application Evolution Vision And Executed Spikes 2026-11-18](research/live-application-evolution-vision-and-executed-spikes-2026-11-18.md)
- [Live Plugin Evolution Final Research And Architecture 2026-11-17](research/live-plugin-evolution-final-research-and-architecture-2026-11-17.md)
- [Portable Live Plugin Mechanisms And Library Design 2026-11-17](research/portable-live-plugin-mechanisms-and-library-design-2026-11-17.md)
- [Live Plugin Evolution Vision And Evidence 2026-11-14](research/live-plugin-evolution-vision-and-evidence-2026-11-14.md)
- [Plugin Choice Deepening 2026-11-06](research/plugin-choice-deepening-2026-11-06.md)
- [Plugin Research Synthesis and Authority 2026-11-05](research/plugin-research-synthesis-and-authority-2026-11-05.md)

### Design questions

- [Hot Reload and Generation Replacement](research/hot-reload-and-generation-replacement.md)
- [Reusable Generation Mechanisms and Ownership](research/reusable-generation-mechanisms-and-ownership.md)
- [Temporal and Rollout Orchestration](research/temporal-and-rollout-orchestration.md)
- [Critical Components and Language Boundaries](research/critical-components-and-language-boundaries.md)
- [Customization Without Forks and Scale](research/customization-without-forks-and-scale.md)

### Industry evidence and counterexamples

- [Plugin Industry and Scale Review 2026-11-05](research/plugin-industry-and-scale-review-2026-11-05.md)
- [Agent Framework Extension Evidence 2026-11-05](research/agent-framework-extension-evidence-2026-11-05.md)
- [Specialist Plugin Framework Evidence 2026-11-05](research/specialist-plugin-framework-evidence-2026-11-05.md)
- [OpenClaw Plugin and Reload Audit](research/openclaw-plugin-and-reload-audit.md)
- [Production Reload System Evidence](research/production-reload-system-evidence.md)
- [Plugin Platform Reload Evidence](research/plugin-platform-reload-evidence.md)
- [Plugin Ecosystem Scale and Composition](research/plugin-ecosystem-scale-and-composition.md)
- [Stateful Upgrade and Recovery Evidence](research/stateful-upgrade-and-recovery-evidence.md)

### Executed evidence and independent review

- [Packed Extension Consumer E2E 2026-11-05](research/packed-extension-consumer-e2e-2026-11-05.md)
- [Static Composition and Controlled Restart Validation](research/static-composition-and-controlled-restart-validation.md)
- [Plugin Boundary and Failure Experiments](research/plugin-boundary-and-failure-experiments.md)

- [Worker Adapter Replacement Experiment](research/worker-adapter-replacement-experiment.md)
- [Plugin Research Review and Decision Record](research/plugin-research-review-and-decision-record.md)

## Ownership At A Glance

| Owner | Owns |
| --- | --- |
| Get Modular | Neutral identity grammar, declaration schemas, dependency cardinality and bindings, deterministic graph compilation, canonical plans and digests, composition diagnostics |
| Consuming product | Concrete declaration instances, capability payloads and ports, product adapters, desired-profile revisions, literal executable loaders, authorization, generations, lifecycle, routing, and recovery |
| Live Module Updates | Private implementation of the finite cooperative update operation, including preparation, switching, reconciliation, cleanup and observation; calls narrow Host authority/state primitives without creating another canonical authority |
| Extension Foundation | Extension, publisher, artifact, installation, contribution, and artifact-generation identity schemas; trust, OCI distribution, admission, isolation, revocation, retirement, and extension host-protocol primitives |

Product operational authority does not require consumer-written orchestration.
The owner-confirmed standalone library supplies the full reusable operation;
existing graph, resource and physical-custody mechanisms keep their owners.
The [selected cooperative profile](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/decisions/0001-cooperative-update-profile.md)
owns the implemented contract. The [joint qualification record](research/packaged-foundation-qualification-2026-11-26.md#handoff-and-remaining-exits)
records the historical installed EF-to-LMU Node fixture and its limits. Stable public
SPI, durable installation and product Host adoption remain separate work.
See the [current owner map](architecture/live-extension-system-map.md#authority-and-reusable-implementation)
for the preserved responsibility boundaries.

Document IDs are repository-scoped. Extension Foundation `OD-003` governs
extension hosts, public extension SPI, invocation, and extension-state
migration. The separate [Get Modular `OD-003`](https://github.com/agent-teams-ai/get-modular/blob/c0df3df08528480359a083daef980a90217884ff/docs/open-decisions/OD-003-v1-compatibility-diagnostics-and-resource-limits.md)
governs Get Modular V1 compatibility, diagnostics, and resource limits.

Documentation is repository-owned and checked through the unified Docs Protocol
and Engineering Foundation. Accepted ADRs are immutable; unresolved choices
remain explicit open decisions. The consumer-owned adoption authority is
`architecture/foundation/docs-protocol.yaml`; agents follow
`.agents/skills/docs-authoring/SKILL.md` and begin with `pnpm docs:info`.

## Current migration and TEST qualification

- [Title plugin Cubic review, 2026-12-20](research/title-plugin-cubic-review-2026-12-20.md)

- [Point compatibility migration](architecture/point-compatibility-migration.md)
- [Title rule TEST verification, 2026-12-20](research/title-rule-test-verification-2026-12-20.md)

## Paradev implementation reference (2026-12-02; advisory)

[Central source-pinned research dossier](https://github.com/agent-teams-ai/engineering-research/blob/bac02d07ee3bce3a0b4b2efd318ce0510c9597e7/docs/competitors/competitor-watchlist.md#paradev-targeted-source-audit-2026-12-02) (PD-13/14/15). Study discoverable CLI/SDK/MCP/skill interfaces and provider adapters. Compare the existing extension installation, authorization, compatibility and executable-trust contracts; do not infer a trustworthy marketplace or hot-update mechanism from package examples.

Reference only: inspected source and documented claims, no executed competitor benchmark or adoption. Reconcile current owner evidence, existing contracts and counterexamples before considering a change; no new implementation is authorized by this link.
