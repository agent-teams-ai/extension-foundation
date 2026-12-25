---
id: architecture.plugin-delivery-plan
type: architecture
status: proposed
owner: architecture
summary: Current plugin delivery responsibilities, headless boundaries, open contracts and evidence gates separate from the shared live-update operation.
---

# Plugin Delivery Plan

<!-- cspell:words PubGrub MikroORM noncanonical -->

## Plugin platform successor, 2026-12-25

The proposed [plugin platform plans](plugin-platform/README.md) continue this work with
a shared Host, author tools and fixtures. New platform work is planned there.
Sections below keep their dated scope and evidence.

## Point compatibility successor, 2026-12-20

[ADR-0021](../decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
and its bounded [ADR-0022 successor](../decisions/0022-complete-point-binding-and-author-snapshot-semantics.md)
own the single modern Core API and release-bound planner v3 policy.
The [migration guide](point-compatibility-migration.md) separates export removal,
manifest/prior-plan changes and opt-in inert Wasm asset capture. Earlier matcher,
v2 policy and private-package sections below retain their dated historical scope;
they are not upgrade recipes.

The current [verification record and 38-criterion coverage](../research/title-rule-test-verification-2026-12-20.md)
retain the exact maintained native receipt and separate historical archive.
This ledger describes bounded TEST evidence, not completed production adoption.

| Delivery boundary | Current state | Remaining qualification |
| --- | --- | --- |
| Core/planner migration and API governance | Implemented; accepted exact API approvals; focused tests and remote 290-case qualification passed | Final installed candidate integration and required final checks |
| Packed Core | Five strict installed consumers and retained published schema-2 replay passed | Preserve exact final archive/cohort lineage |
| Native title profile | Source 19 manual TEST evidence joined selected signed bytes, GM/LMU and browser with maintained native identities | Fresh joined verification after review fixes and exact final archive/CI lineage |
| Personal PostgreSQL policy | Source 19 passed durable trial/consent/reservation, no-replay, cold-process restart and joined publication/recovery controls in the linked TEST verification record | Preserve exact final archive/cohort lineage; production adoption remains separate |
| Author kit and browser panel | Source 19 manual TEST evidence records independent author context and the joined real-browser journey | Fresh joined verification after review fixes; no final review or production claim |
| Release and permanent consumers | Not published; no production adoption | Separate release checks and permanent dependency migration, including `typescript-backend-template` |

This delivery targets the complete user journey in a TEST Host with emulated
identities/data and real GM/EF/LMU/isolation mechanisms where claimed. Real
product adoption and production Host admission remain outside scope. Unsupported
isolation/runtime profiles remain explicit. The 38 rows distinguish bounded
passes from missing joined receipts; a native receipt is not a completed E2E.

## Current plugin work and evidence

### Public npm releases of the ordinary libraries, 2026-12-13

[ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
replaces the publication-deferral clauses of ADR-0016 and ADR-0017 for the five
ordinary libraries only. At release preparation on 2026-12-15, the initial `0.x`
release of the admitted archives awaited bootstrap and registry verification; the
[package releases guide](package-releases.md) owns
install, update, migration, the verified compatible set and the release runbook.
Earlier dated sections that call these packages private or unpublished keep
their original scope. The public plugin SPI, stable contracts, production Host,
product authorization and containment rows below are unchanged.

### Project integration foundation, 2026-12-13

**Owner assignment:** make the existing plugin foundation directly usable by
projects before adding their concrete product features. Prepare and critique a
bounded implementation plan, execute independent lanes in parallel, qualify
the actual installed integration and repeat review until material findings are
closed. Another agent owns supported EF publication, release policy and npm
delivery. This increment does not change that ownership or implement Orchestrator
PR #174, a catalog service, a product grant/confirmation service or a new UI.

**Starting source:** merged [PR #95](https://github.com/agent-teams-ai/extension-foundation/pull/95),
main `53cd5f334578bbccd189a8418365b97284fd567e`. The five private library profiles,
R1–R6, contract-only author route and prior signed lifecycle are delivered.
Their old estimates are not remaining work. The new project-facing outcome is
one editable, independently compiled integration of the existing contracts and
mechanisms; it is not production adoption or stable/public SPI admission.

#### Demonstrated gaps and useful exit

1. A root receiving independently declared heterogeneous extension points must
   currently maintain its own payload union or erase it to `unknown`. A strict
   TypeScript 7.0.2 experiment rejects the natural tuple call with `TS2345`.
   A small inference overload accepts that same call while preserving existing
   explicit-payload calls and all runtime semantics. Unknown inputs stay unknown;
   a string point ID alone does not establish a payload type.
2. `ArtifactBinding` callbacks are already invoked without a receiver, but their
   types do not declare that calling convention. Explicit receiver-dependent
   methods can pass compilation and then lose their owner. Match the public
   declarations to the existing behavior; ordinary functions, closures and
   explicitly bound methods remain supported.
3. The signed catalog/planner journey invokes its selected examples directly;
   the GM/Effect/LMU Review journey uses fixed candidates. No current cold
   consumer carries one actual selected artifact plan plus project configuration
   into the useful composed update. The generated author kit includes a compiled
   TEST Host, but does not provide editable project composition through ordinary
   public library roots. Close this specific join and authoring gap in the
   existing fixture/kit, preserving the independent qualification harness.

Completion means that an external project can obtain the private exact cohort,
compile the supplied editable Host composition without the producer checkout or
TEST Host/admission dependencies, define its own narrow authority/effect ports,
and exercise signed selection, useful invocation, replacement and cleanup.
The project's semantic contract, configuration and state remain its own.
The maintained Review/Quota behavior is the representative consumer, not a new
product feature or a universal plugin category model.

#### Selection and alternatives

| Option | Incremental implementation / qualification LOC; focused engineer-days | Confidence / scoped reliability / complexity | Decision and falsifier |
| --- | --- | --- | --- |
| Document the current split journeys and retain compiled TEST Host delivery | 0–20 / 0–40; 1–2 | 5 / 8 / 2 | Insufficient for the assigned editable project outcome: a cold consumer still cannot connect a real selected plan to its own composed Host |
| Extend the existing kit with a narrow editable project composition and actual selected-plan join; correct the two demonstrated type boundaries | 350–700 / 400–850; 3–6 | 8 / 9 / 5 | Selected within the existing private profiles. Producer removal, public-root-only compilation, changed configuration/plan and held-A/new-B useful effects must discriminate the implementation |
| Introduce a separately admitted generic integration package/SDK | 800–1,600 / 900–1,800; 6–10 | 5 / 8 / 8 | Deferred: there is no demonstrated second reusable orchestration mechanism; it adds a package/admission surface before the direct composition has proved inadequate |

These are new handwritten implementation/integration and qualification estimates,
not quotas, measured reliability or delivery promises. Documentation, generated
output, vendored archives, release engineering and product-owned services are
excluded. The strongest counterexample to the selected route is a source kit
that merely copies a hidden TEST Host and makes each project maintain lifecycle
logic. The cold import graph and direct use of the existing LMU operation must
reject that result. Revisit a shared API only for an observed repeated mechanism.

#### Contracts that the implementation must preserve

| Boundary | Owner and contract |
| --- | --- |
| Author semantics | Separately packed pure owner contract; payload behavior, errors and configuration belong to that point. A new feature exports its own point without editing a central payload-type union |
| Contribution admission | Existing EF core performs whole-batch metadata/payload admission. The narrow project carrier decoder only bounds/decodes its selected wire profile; it cannot replace the matcher or infer grants |
| Artifact selection | Actual signed candidate manifests and the existing WASM planner select an exact canonical plan. Every admitted eligible candidate is captured as required by ADR-0018; failed capture cannot shrink the universe |
| Installation and configuration | Copy project-owned installation/domain identity, target/scope, desired/configuration basis and effective configuration before suspension. After actual asynchronous capture/planning, bind that original snapshot with the full exact selected plan and applicable ABI/composition/facade identities |
| Module composition | Existing public GM declarations, bindings and assembly produce the actual useful graph. Select only explicitly mapped supported providers; refuse an unsupported selected entry before evaluation rather than silently dropping it |
| Invocation and authority | The existing LMU facade retains generation affinity. The existing owner publication operation compares captured project basis and expected head and commits its new head/original receipt atomically. Project-owned receivers enforce current effect authority; selection identity is not a grant |
| Lifetime and state | Existing LMU/Effect owners retain actual preparations, calls and cleanup. Keep initial/retained owners and recovery handles until ownership is actually released. Project data is borrowed; removing executable routing never implies deleting user data |
| Failure and reconstruction | Preserve original LMU handle/receipt outcomes and uncertainty. No new result protocol, retry coordinator, Host database or recovery algorithm. Claim only the actually exercised orderly or separately qualified durable profile |
| Distribution | Extend the existing private kit with source, exact cohort facts and instructions. Supported release, public package identities and publication stay with the release agent |

Capture scalar inputs and callback references before awaiting. A mutated caller
object must not alter an admitted selection; a current project revision change
must refuse stale preparation/evaluation and publication. A revision check before
an asynchronous preparation does not substitute for the owner's conditional
publication. Use the existing LMU authority basis/head operation; the reference
owner holds basis, head and original receipts in one state. Keep executable digest, configuration
revision, installation identity and generation identity distinct. The outer
consumer may bind these facts into its own finite candidate identity without
introducing another EF wire format or declaring that identity to be authority.

#### Parallel ownership and execution order

| Lane | Allowed paths / writer | Exit |
| --- | --- | --- |
| M0: integration owner | This plan, OD-003, research, package guides, shared root/profile/kit wiring, admission records and PR | Record exact cohort and supported target; keep one shared-file writer and no publication changes |
| M1: ordinary type contracts | Core matcher, Node artifact callback declarations and their existing installed consumers / author lane | Real TS7 rejects the old natural call and accepts the new heterogeneous owners; incompatible payload use and explicit receiver requirements still reject |
| M2: exact project selection | New narrowly owned project-selection/contract files in the existing composed Review consumer / composition lane | Actual planner output and copied configuration select only matching captured artifacts and a supported literal GM binding; stale/changed inputs refuse before evaluation |
| M3: editable project Host | Project Host/preparation-facing files in the same consumer and focused integration observations / Host lane | Ordinary public imports, actual existing LMU/GM/Effect ownership, useful replacement and truthful close/recovery outcomes |
| M4: source delivery and integrated qualification | Existing author-kit producer/qualification and package campaign / integration owner | Editable source is relocated and compiled after producer removal; exact archive cohort and actual end-to-end outcomes are recorded |

M0 selects the already published ordinary `live-module-updates@0.4.0` archive
for the new project lane, preserving the exact retained 0.2 historical lane.
The observed npm archive SHA-256 is
`4c9b29448d1ebeb76c2c48b4a8008c06e8348b8afbe768e42121adb0c49aadb8`;
the [successful LMU release](https://github.com/agent-teams-ai/live-module-updates/actions/runs/49031265815)
is bound to `1bdad4636500efd4adad0270d6f1aa18494dfab2`. Confirm those bytes and
actual public declarations in the installed consumer. Ordinary root use does
not install SQL peers. The optional PostgreSQL recipe uses the same preparation
and compatibility ports and the existing LMU adapter; this increment does not
claim its separate crash/durable profile from an orderly in-memory witness.

The retained author kit/Host 0.2 and editable project 0.4 have separate manifests,
locks and installation roots. The project resolves exactly 0.4 from its own
root and cannot acquire TEST Host/admission packages through the parent kit.

Publish the plan in one Draft PR before tracked implementation. Review the
contract and scope packet from ownership, lifecycle/authority and external
consumer perspectives; apply findings before dependent writers start. M1 can
then proceed independently while M2/M3 agree on their small shared contract.
M4 integrates their reviewed source and runs focused installed checks before
the existing complete source-bound producer. Preserve the current Node/Chromium,
native signature, old author and aggregate/restart regressions; do not replace
their historical evidence or weaken required checks. New finite JS/TS commands
use the existing qualified node-or-bun-backed path.

#### Falsifying acceptance and delivery

- Two separately declared points compile through the installed core without a
  central union; erased owners remain unknown, invalid explicit generics and
  incorrect payload access reject. Existing explicit generic users still work.
- Artifact authorize/validate ordinary callbacks observe no supplied receiver;
  closures and bound methods work; an authorization refusal prevents evaluation.
- Signed manifests feed the actual planner and produce the exact artifact set
  used by GM. Tampered, unselected, unsupported or mismatched candidates never
  evaluate; required/optional provider semantics remain with the existing planner.
- Installation/configuration values are copied before suspension. Mutation,
  stale desired revision, changed configuration under a reused identity, and an
  altered exact plan cannot inherit the original selection or receipt.
- Hold preparation under project basis r1, change the owner basis to r2 while
  the LMU head remains unchanged, and finish preparation. The original publish
  must refuse against the same captured basis and preserve its original outcome;
  preparation success cannot authorize stale configuration.
- Install/invoke A, refuse incompatible B, retain an actual A call while useful
  B serves, and demonstrate a same-artifact configuration change with distinct
  admitted identity and expected output. Current receiver denial withholds the
  effect. Disable/remove preserve admitted ownership until settlement.
- A failed preparation and incomplete cleanup retain their real owners and
  original outcomes. No test cleanup path is presented as application success.
  Existing user data/sibling useful work and the selected restart guarantees
  remain intact; unsupported crash/remote-resource recovery is explicit.
- Relocated editable Host source uses actual installed declarations and public
  package roots, with no checkout aliases, candidate-admission TEST archive,
  compiled TEST Host delegation or author global hook. The pure author remains
  independent of Host, EF, GM and LMU runtime dependencies.
- Self-review and independent complete-diff reviews cover code, types, packaging,
  authority/lifetime and claims. Fix all in-scope findings, then run applicable
  final-head gates, existing authorized merge and actual resulting-main checks.
  Queued/skipped/failed results remain distinct from executed passes.

The highest-risk unknown is whether the supposedly ordinary project still hides
its plan/configuration or lifetime decisions inside qualification helpers. The
source-hidden installed consumer and rejecting identity/custody cases are the
primary falsifiers. Rollback returns to the previous complete private cohort;
do not relabel old locks, archives or evidence. The existing
[author/integration research](../research/plugin-author-contracts-and-independent-development.md)
and LMU's current owner guide supply prior evidence; new observations and review
dispositions are appended there rather than starting a parallel research roadmap.

**Review ledger:** three independent source/contract audits identified these
gaps. Plan review round one accepted the type/DX lane and found one material
publication race: a pre-preparation revision check did not protect the later
head/receipt commit. The selected owner operation and paused-preparation falsifier
above close that plan gap. Review also separated initial scalar capture from
post-verification plan binding and required independent 0.2/0.4 install roots.
All three lanes approved the revised plan before implementation. M1 then passed
its actual installed core/type checks; M2/M3 and the external harness passed
strict TypeScript 7 checks against the selected public declarations. Independent
implementation review corrected installation filename collisions and loss of a
synchronously throwing initial close. The existing resource key now includes
captured installation identity for the new project only; initial cleanup stores
its original promise before calling the foreign owner. Both corrections have
focused independent controls and are included in the signed installed campaign.

Integration review also replaced a bootstrap-only candidate array with a
captured synchronous project-owned resolver: a project can select a new release
or configuration after startup without adding another registry. The real
late-selection case is part of the joined harness. Source-delivery review moved
the selected packet comparison before installation and removed an accidental
`yaml` import from the generated CLI by separating producer and packet-consumer
helpers. The installed signed proof and complete source review are recorded
below; final admission and delivery remain separate gates.

The first joined signed campaign exposed a real initial-cleanup defect: after
failed readiness, Effect had already attempted the file finalizer and retained
its failure in the failed child scope. A later successful runtime disposal hid
that original failure from the previous bridge. The correction creates the
actual native custody before acquisition, captures the original file close and
permit owner, and retains the full original finalizer result. The same custody
reports that debt without duplicating it as a disposal failure; an independent
disposal failure remains separate. Raw graph callers retain their previous
failure behavior. The real signed installed project then passed its full
selection/update/configuration/isolation campaign, including the unchanged
failed-initial-close assertion. That focused rerun reused its installed cohort;
complete cold source-delivery and hosted proof remained separate at that
checkpoint.

The mandatory changed-work gate also found omitted source classifications and
then an actual root/fixture dependency cycle. The three qualification/facade
sources now belong to the existing composed-consumer fixture; producer/profile
helpers remain in the repository test boundary. Only the fixture's actual
planner public-root dependency is added. The cold packet's qualification bytes
remain identical, and the complete Foundation policy reports zero diagnostics.
Independent review approved this directional correction without a new package,
root LMU dependency, cycle allowance or source exclusion.

**Qualified source:** `a21e3f86148818f05498fd813e59c5f24f1e4b37` passed
[push run `49040243337`](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49040243337),
attempt 1. Package job `150844661292` and collector `150847168522` both
completed successfully. All five genuine proof records bind the unchanged
workflow identity and the independently recomputed 379-file source digest
`61481437572fe85882a2d6518f9b1aa3ab94e11d3def686cef1ba3ec3583e23b`.
The complete campaign passed independently installed core consumers, actual
Node/Chromium planning, signed artifact and GM/LMU execution, the relocated
author/source kit and finite native Wasm. The retained Node 24 campaign used
the same selected artifact bytes; the actual cross-runtime comparison passed.
Ordinary hosted Docs authoring separately passed 9/9 tests. Independent review
of the complete source diff found no remaining material issue.

The final follow-through changes only the five admission references, policy
fingerprints and excluded delivery/research records. It must preserve that
source digest, pass authenticated final-head admission and required checks,
complete the already authorized merge, and verify resulting main. A technical
agent review is not an independent human GitHub APPROVED. The existing owner
route applies only with its actual identity, permission and check conditions.

### Owner callbacks and explicit optional providers, 2026-12-12

**Current assignment:** review the implementation again before many independent
modules and features adopt it; fix material integration defects, including
deliberate breaking changes. The baseline is the completed
[PR #94](https://github.com/agent-teams-ai/extension-foundation/pull/94), main
`d18447e543f611a57671cc27c827b5fdc0917f5e`. Its six successful resulting-main
workflows remain evidence for that source. The later closed-PR identity event
is a retained refusal, not a failed main or permission to alter the guard.

Three independent read-only reviews covered production composition, the
existing GM/LMU Host and the external author route. The last two found no new
material defect. Preserve their supported finite profiles and existing evidence;
do not expand this delivery into a general Host, arbitrary-scale benchmark,
public publication or product integration. The
[callback and provider research](../research/plugin-author-contracts-and-independent-development.md#owner-callback-and-optional-provider-review-2026-12-12)
records the reproduced callback failure, planner observations, alternatives,
counterevidence and compatibility choices.
[PR #95](https://github.com/agent-teams-ai/extension-foundation/pull/95)
contains this increment and its current execution evidence.

| Owned boundary | Selected correction | Required observable result |
| --- | --- | --- |
| Core trusted predicates | Declare and invoke receiver-free validators in both existing matchers; retain captured callback references | A regular predicate observes no supplied receiver; closures and explicitly bound methods retain their settings; declared receiver dependence fails installed strict compilation |
| Artifact planner optional routing | An explicit peer binding chooses the only optional route; Host inventory is used only without a peer binding | Selected peer wins over a same-name Host capability; missing or incompatible peer never silently falls back or installs another provider |
| Optional result identity | Distinguish Host and plugin sources with a frozen tagged provider object | A plugin literally named `Host` stays distinct from the Host, and output mutation cannot contradict canonical bytes |
| Policy compatibility | Advance planner policy and adapter to v2; preserve manifest, solver and capability contracts | Old input and prior-lock policies refuse before solving; callers explicitly replan and authorize any existing rebind delta |

One integration owner edits this plan, research, package guides, shared policy
assertions and admission records. The core lane owns its three production
files, the existing type controls and installed receiver consumer. The planner
lane owns its model/adapter and existing common installed Node/Chromium corpus.
Reuse the real PubGrub WASM, SemVer 7.8.5, existing core archive installation,
signed catalog-to-artifact journey and unchanged author/Host campaigns. GM and
LMU mechanisms and dependency pins remain with their current owners.

Execution order: publish this plan in one Draft PR; implement the two disjoint
lanes; run focused strict and installed checks; review the complete diff and
fix material findings; run the existing source-bound producer; adopt only its
genuine five-package evidence; verify all applicable checks on the final head;
merge through the existing owner route and verify resulting main. Queued,
skipped, failed and completed checks retain their distinct meanings.

Initial incremental estimate: 20–80 production lines, 150–300 test/fixture lines
and 100–180 documentation lines, excluding generated artifacts, dependencies
and refreshed evidence. Complexity 3/10, expected reliability for this finite
profile 9/10, direction confidence 9/10 and estimate confidence 7/10; allow
1–3 focused engineer-days including qualification/review, not a delivery promise.
The highest-risk unknown is whether optional precedence hides a permitted route
change; exact provider, canonical policy and allowed-rebind controls are the
falsifiers. Delivery records replace estimates with observed results.

Migration removes dependence on a supplied predicate receiver and explicitly
replans v1 planner input/locks under v2. Do not rewrite retained v1 evidence or
relabel a persisted lock. These changes do not alter contribution carrier,
point/payload revisions, executable Review ABI or the LMU facade. Rollback uses
the previous complete qualified private artifact cohort; mixing old planner
policy with new results is not supported. Readiness remains limited to the
named library and TEST profiles until their separate public/product gates pass.

Implementation source `c52a06f954185bf3565a5eb066e1a1122b116707` changes five
production files by 21 added and 13 removed lines. Two independent complete
source reviews found no remaining critical/major issue. The exact source passed
[package campaign 49026465602](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49026465602),
attempt 1, including five installed core consumers, the actual Node/Chromium
planner, signed artifacts, the independent author and finite native Wasm.
Node 24 reused the retained cohort and passed its joined qualification; the
standalone five-consumer core suite ran on Node 26. The source inventory contains
358 files, digest
`364c9eb81586fa92bb32746ad4e993d88b51ebdd2995b66b6ecf1fe2c1de51ec`.
Five genuine collector records refresh the prior source's admission references
without changing the authority or source selection. The research ledger retains
local failures and exact hosted archive identities. Final authenticated
admission, reviewed metadata head, protected delivery and resulting-main checks
are recorded in PR #95; source qualification alone is not final delivery.

### Integration contract hardening, 2026-12-12

**Current owner follow-through:** examine the remaining contract and integration
choices that could force many future plugin authors or consuming projects to
refactor. Compare current industry evidence, including OpenClaw, against the
existing owners and executed examples. The owner permits deliberate breaking
changes before adoption. Extend the existing author route and realistic TEST
Hosts only for a demonstrated missing invariant; real-product integration,
public release and a new generic SDK remain outside this increment.

The preceding authoring increment is delivered in
[PR #93](https://github.com/agent-teams-ai/extension-foundation/pull/93), main
`37f2405b15c5eeae7a8d27f8868eceb7bc0765e0`. Its successful source-hidden author,
signed installed journey and final-main qualification remain valid evidence
for that source. This follow-through does not reopen or relabel those results.

The [integration evolution research](../research/plugin-author-contracts-and-independent-development.md#integration-evolution-follow-through-2026-12-12)
owns the confirmed experiments, credible alternatives, pinned industry sources,
independent version matrix and migration. [PR #94](https://github.com/agent-teams-ai/extension-foundation/pull/94)
contains the implementation and delivery evidence.

| Boundary | Confirmed old behavior and selected correction | Reviewable exit |
| --- | --- | --- |
| Callable semantics | A strict valid author passed the current 14 cases yet behaved differently under two Host receivers. Declare `this: void` for functions/callbacks and make the existing Host/oracle calls unbound | Plain functions, closures and bound methods pass; explicit receiver requirements and implicit receiver-sensitive behavior refuse. Keep 14 meaningful cases, strengthen callback observations |
| Admitted input | Changing the caller's DTO changed an already held result and could convert a read into a publication request. Capture the two scalar fields synchronously at the existing ModuleEntry | Immediate and held mutations preserve the admitted title/read intent while actual receiver authority remains live |
| Captured settings | A mutable parsed contribution changed repeated admission under the same digest/closure. Retain encoded contributions as an immutable string | Initial signed default 80 remains stable without a masking Host override; explicit configured replacement still selects limit 5 |
| Physical resource identity | Different domains sharing a parent and local generation ID collided on actual exclusive open. Include the authoritative preparation domain and generation in the existing native key | Same generation, same parent, two domains and independent useful settings; closing one preserves the other, actual capacity/FD cleanup and borrowed sibling |
| Industry applicability | OpenClaw separates API/support/data migration; VS Code distinguishes direct local API from remote communication; Fastify provides the counterexample of explicitly bound methods | Preserve independent versions, declared ownership/placement and unchanged consumer/provider compatibility evidence. No new general SDK, RPC or lifecycle owner |

The selected successor separately changes executable ABI to
`document/review-rule@2` / `document-review-v2`, GM Review to revision 2 and
LMU facade `fixture/review-invocation` to revision `"2"`. The latter changes for
input ownership, not by numerical derivation from another boundary. EF carrier,
point/payload schemas and kit format stay unchanged. A genuinely signed ABI1
control first verifies successfully, then refuses at the new binding before
authorization or execution of that artifact. Historical archives remain fixed.

Two independent technical source reviews found no remaining critical/major
issues in the joined correction; the small configuration-only successor also
passed independent review. The exact source
`fca1ca98c335815883874b043fb17fff5807613e` passed hosted signed package
qualification on both selected runtimes in run `49017677530`, including the
ordinary relocated author. Its delivered kit is byte-identical to the local
qualified archive, SHA-256
`8f3f587f6da163dc08ce7f71688dced3e0097595dfc00568435df8d3a87f34b2`.
The independent R4 consumer also passed with unchanged R3 author source and the
producer checkout unavailable; a strictly typed receiver-dependent author was
refused by the signed semantic oracle. R4's initial missing-store failure was
resolved through ordinary consumer pnpm configuration, without changing the kit.
Final authenticated admission, reviewed head, protected delivery and
resulting-main checks are recorded in PR #94 and the research ledger.
Documentation review also exposed a narrower missing proof: earlier updates
changed configuration and executable together. One existing history transition
now keeps the same artifact with a new setting; the signed campaign passed its
useful result and original receipt through the unchanged 16-step history and
subsequent restart. Restart restores final A with limit 20 and retains the
intermediate configuration-only receipt. This exercises the existing model
without adding a mechanism.

One integration owner controls this plan, research, guides, shared profiles,
inventories and delivery. Read-only reviewers investigate independent seams;
implementation lanes receive disjoint paths after the evidence selects a fix.
Get Modular remains the composition owner. LMU remains the update owner. The
current LMU main is `b4441cd67d880b88e7acb9ca39287413305c9978`; its delivered
private 0.3 contract is reference evidence, while this EF consumer retains its
already qualified 0.2 archive until an explicit dependency upgrade is selected.

No new production package or shared core mechanism is introduced. The initial
estimate was 40–120 changed integration/example lines, 100–240 qualification
lines and 120–220 documentation lines, at confidence 5/10. The confirmed scope
is approximately 335 changed TEST contract/Host/check lines across 21 existing
source files, plus the existing guide/research/plan and required admission
metadata. Estimate confidence is now 7/10; direction and expected reliability
within the selected profile are 9/10, complexity 3/10. The 1–3 focused
engineer-day planning range includes integration/review, not an extra mechanism
or a promised completion time. Actual execution records supersede estimates.

Acceptance: source-backed dispositions for each costly boundary, a consistent
ordinary author contract, meaningful rejecting controls for any selected fix,
existing packed/installed qualification on the exact source, independent final
review and protected delivery with resulting-main checks. Preserve historical
archives and accepted ADRs. A stronger future state, stream, isolation, UI or
publication profile keeps its own owner and qualification rather than becoming
an implicit promise of this change.

### Observed pre-adoption qualification, 2026-12-13

The first delivery, [PR #99](https://github.com/agent-teams-ai/extension-foundation/pull/99),
is merged at `4e094b3437f9c585a8447b9b43cb8974374570f9`. The second delivery,
[PR #100](https://github.com/agent-teams-ai/extension-foundation/pull/100), has a successful
[source qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49118905481)
on `5594b6e95d535665d2d2d4fefbdbed660887e987`, before final integration
checks and merge. The retained
[artifact archive](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49118905481/artifacts/16677714484)
has SHA-256 `a7694df6f11c75f13ccb74bf55c548e0d8a7c1bfa547289a0521a9964a66efc4`.
All five package archive digests match the previous admitted cohort. The
collector produced five receipts over the same source-input digest
`0c3eb6ccd4fd6f5f28d4e662b4c20af3286156be4c5d97acb53725fd4ec7d0ec`.
The standalone admission job on the producer push is intentionally skipped;
the final PR and main CI must verify the refreshed admissions.

| Lane | Observed installed evidence and limit |
| --- | --- |
| P0.1 composition | One exact signed plan, two independent executable domains, shared inert dependency; held Review A survives replacement by B, Quota is unaffected, removal and native cleanup observed. |
| P0.2 compatibility | Retained historical 900-byte author executable and old declarations are used without source recompilation; the exact bytes are signed again by the disposable fixture publisher, not claimed to carry their original OCI signature. |
| P0.3 authoring | External author compiles, bundles and executes the opt-in locked pure-JS dependency profile, with exact integrity, license evidence and rejection controls. No general dependency admission or sandbox guarantee. |
| P1.4 reconstruction | Actual PostgreSQL 19.0 and process locking, using the existing LMU PostgreSQL owner and exact unpatched MikroORM peer closure. Six distinct processes per Node runtime; original committed and rejected receipts survive restart, stale basis and missing exact candidate are refused, disabled reconstruction evaluates nothing, six owned resources released once, borrowed data retained. |
| P1.5 scale | Real installed WASM planner, five repetitions per scenario, deterministic shared requirements and exact replacement delta. 10 and 50 roots pass; the 100-root input exceeds the existing byte limit and refuses before WASM. |
| P1.6 integration | Editable source packet: 11 TypeScript files and 1,011 nonblank lines; independent strict compilation and diagnostics on the exact installed cohort. Human time to first plugin was not measured. |

The durable report and its Node 24 repeat retain the same frozen dependency
lock. Node 26.12.1 and Node 24.22.3 each execute all six process phases.
The missing-candidate and disabled phases have zero evaluations and zero
owned releases; the other phases show the actual acquisitions and releases.
The PostgreSQL fixture is separate from the ordinary project packet and is
not a new product store or production database requirement.

Initial and single-root replacement median planning times (milliseconds,
five samples, shared Linux runner) were:

| Runtime | 10 roots initial / replacement | 50 roots initial / replacement |
| --- | ---: | ---: |
| Node 26.12.1 | 0.332 / 0.344 | 1.493 / 1.294 |
| Node 24.22.3 | 0.346 / 0.353 | 1.671 / 1.379 |
| Chromium 158 | 0.375 / 0.350 | 1.415 / 2.025 |

The 100-root initial request is 67,252 bytes; replacement is 82,111 bytes.
Both exceed 65,536 bytes and return the budget refusal with zero WASM calls.
The observed 50-root initial / replacement inputs are 35,002 / 42,561 bytes.
These are synthetic metadata planning measurements, not 50 simultaneously
executing plugins or a production throughput promise. The real two-domain
signed journey, not the synthetic measurement, supplies lifecycle evidence.

A coordination review also identified an unnecessary increase in the existing
workflow and test time limits. The source run completed in 10 minutes 33 seconds;
its packed artifact checks took about 139 and 130 seconds. Restore the original
20-minute job and 300-second test limits and require a new full source-bound
qualification. The earlier receipts document the observed run, not the changed
workflow or test source.

Review corrections include preserving original receipts before a failed attach
closes its session, keeping native installation failures visible, and cold
resolving the disposable PostgreSQL peer context with exact integrity and edge
checks. No runtime policy, dependency gate or required check was weakened.
Production adoption, public SPI/release, hostile-code containment, arbitrary
crash guarantees and additional execution profiles remain at their own gates.
The release branch [PR #97](https://github.com/agent-teams-ai/extension-foundation/pull/97)
is independently owned and not modified here.

### Multi-plugin pre-adoption programme, 2026-12-13

**Owner assignment:** complete the next project-facing foundation increment in
this order: independent multi-plugin composition, previously built plugin
compatibility, practical dependency-aware authoring, persistent reconstruction,
measured scale, and integration/diagnostic usability. Work in a draft PR with
immediate useful commits, critique each boundary before implementation, and
deliver tested, reviewed results. Breaking changes are permitted before adoption
where demonstrated, with explicit revision and migration decisions. Publication
of the five ordinary EF libraries remains with the separate release owner.
Concrete product features and production SPI admission remain separate.

#### Baseline and decisions to preserve

The starting EF main is
[246fb4b1](https://github.com/agent-teams-ai/extension-foundation/commit/246fb4b1fd34623d2733ad72d7640e7318384c5d).
PRs #90–#96 and #98 already deliver R1–R6, independent authors, receiver-free
callbacks, explicit optional-provider routing, source-owned project integration,
and the PostgreSQL attachment recipe. Their old estimates are not outstanding.
The [editable Review project](../../fixtures/composed-review-consumer/README.md)
selects exactly one Review provider with at most one inert artifact dependency.
Its selection refuses unsupported host, peer, optional, provided-capability and
permission declarations. This is a deliberate finite graph, not a general
multi-plugin composer. It must continue to pass unchanged.

Current related owner sources inspected on 2026-12-13:

- [GM common assembly](https://github.com/agent-teams-ai/get-modular/blob/f2810bdea9f98e6896313cfe105f8a5653654067/docs/architecture/common-assembly.md)
  owns exact capability descriptors, explicit bindings, ordered collections,
  deterministic composition, and resource construction handoff.
- [LMU author reference](https://github.com/agent-teams-ai/live-module-updates/blob/3bba8e666ad8b4a04a9e3a78b700de22df60699c/docs/architecture/agent-module-reference.md)
  distinguishes independent activation domains from a coherent replacement
  closure. Its [connected graph](https://github.com/agent-teams-ai/live-module-updates/blob/3bba8e666ad8b4a04a9e3a78b700de22df60699c/tests/qualification/composed-document/README.md#one-connected-256-processor-closure)
  already exercises 259 entries and 513 dependency edges with actual useful
  output and physical resource retirement. Do not rebuild that graph engine.
- LMU [#74](https://github.com/agent-teams-ai/live-module-updates/pull/74) merged
  native IndexedDB/Web Locks and shared durable recovery. [#75](https://github.com/agent-teams-ai/live-module-updates/pull/75)
  is a separate additional browser qualification and dependency update. Verify
  exact published bytes before selecting a later cohort. EF's browser planner
  is not a complete browser executable installer.
- EF [#97](https://github.com/agent-teams-ai/extension-foundation/pull/97)
  is separately owned and open at this observation. It changes package versions,
  release/archive tooling, lockfiles, source evidence policy, and documentation.
  Do not edit its release branch, baselines, or admissions. Integrate the actual
  merged release route before final qualification if that source changes.
- Orchestrator [#174](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/174)
  remains a separate private product integration. No production grant service,
  authentication, UI, or product confirmation issuer is assigned here.

The existing [operation design](extension-operations-and-dependency-resolution.md)
and [reuse research](../research/reuse-first-live-plugin-updates-2026-11-22.md)
already compare dependency closure, explicit binding, retained generation
semantics, resource ownership and the four contribution operations. C6a's
signed four-operation qualification is historical evidence, not a reason to
duplicate those operations or claim that the editable project already combines
them. New research must answer a demonstrated choice and retain counterexamples.

#### Scope and alternatives

| Choice | Decision |
| --- | --- |
| One update domain for every installed plugin | Reject as a default: dependent modules may require atomic coherent closure replacement; independent plugins should not force unrelated rebuilds |
| One global project graph and update coordinator | Reject as a default: independent work and custody would unnecessarily share replacement and failure boundaries |
| Explicit owner-defined coherent closures and separate LMU domains for independent capabilities | Selected reference direction. Use existing GM binding and LMU update/authority ports, not another affected-graph solver |
| New generic SDK or plugin manager | Defer. Extract only repeated, semantically identical adapter code after two real reference consumers demonstrate it; no new registry, universal service bag, resolver, scheduler or lifecycle protocol |

EF owns signed inert artifact facts and its planner; GM owns callable
composition; Effect or the selected existing resource adapter owns actual
acquisition and finalization; LMU owns admitted work, publication and retirement;
the consuming project owns desired state, semantic contracts, configuration,
current authorization and business effects. Package versions, semantic
revisions, artifact digest, installation/domain, configuration basis and
generation must stay distinct. Artifact requirements do not create GM slots
or grant permissions. No extension code inside an authority transaction.
The existing whole-batch matching, exact plan binding and current receiver
checks remain mandatory.

#### P0.1 — Multi-plugin composition and live evolution

Use the existing signed artifact fixture, ordinary installed project source,
the actual EF planner and public GM/LMU APIs. Begin with a small independently
observable topology, not a generic framework: two distinct feature owners and
one explicitly shared dependency. One feature uses a selected Review provider;
a second independently authored useful capability has its own semantic contract
and activation domain. Include an explicitly connected dependent capability
inside one coherent closure and a longer-lived borrowed input. Keep the old
single-provider reference as a regression and do not relabel multiple installs
of the same implementation as independent contract ownership.

1. Establish the exact signed candidate inventory, project-selected roots,
   plan and literal binding map. Cover two selected executable roots, at least
   one shared inert requirement, and an unselected compatible or incompatible
   version. Record the expected complete plan independently. Refuse missing,
   extra, tampered and unsupported inputs before evaluation. Select only the
   supported four-operation subset of each point; where the existing C6a
   operation contract applies, reuse its actual order and rejecting cases.
2. Compose the useful capabilities with explicit owner-owned descriptors and
   GM slots. Keep pure author contracts separate. Test independent owner
   payloads and explicit role-to-contract binding. The selected example has
   one provider per point; ordered multi-provider and contribution Replace
   semantics remain separate C6a qualification, not claimed by this profile. Do not give every author access to
   one giant union, global container or implicit provider choice.
3. Assign the dependent graph to a coherent replacement domain and independent
   work to another domain. Use one owner per head/receipt/resource boundary.
   Bind each candidate to its exact executable/configuration/dependency facts.
   Do not equate a plugin ID with an activation-domain ID or demand one
   transaction across independent owners.
4. Hold a useful A invocation, stage B, and show fresh B plus the independent
   capability continue to work. Within a coherent dependency closure, an old
   admitted call sees its original complete dependencies; no mixed generation
   result. Count evaluations, acquisitions and releases independently:
   the unrelated domain must not rebuild, advance its head, close its resource
   or lose work. Add a previously absent domain and remove it while sibling
   work continues. Distinguish remove/disable and deletion of owner data.
5. Exercise failed readiness, denied publication after a basis change,
   incompatible selection, receiver revocation and incomplete cleanup. Failed
   staging leaves the previous useful head; original retained custody remains
   visible. No automatic retry or fallback of an unknown effect.

First use the existing installed composed fixture and its independent source
packet. If the second contract needs a separate source packet, keep a single
owner of common generation preparation and test orchestration; do not broaden
the current literal Review profile silently. Compare declared dependency
impact with the actual GM plan. Use existing LMU closure/domain evidence for
generic mechanics rather than requiring EF to implement those mechanics.

The first reference selects two distinct domains with one executable provider
per domain, a shared inert artifact requirement, and each owner's actual GM
closure. It does not infer functional edges from the inert dependency. The
runtime update is not the EF contribution operation Replace.

**Exit:** cold installed signed-plan-to-GM-to-LMU execution, useful outputs
from two distinct owner contracts, an independently stated dependent/independent
update oracle, exact native teardown and all negative controls. Record any
unimplemented operation profile as such. No production-wide multi-domain atomic
commit, automatic graph partitioning mechanism or side-by-side version resolver.

#### P0.2 — Compatibility of previously built plugins

The contract owner must specify roles separately: caller, provider/author,
Host implementer, wire reader/writer, and testing consumer. The accepted
EF tuple, executable ABI, GM exact value-type revision and LMU facade revision
are separate axes. An optional type member alone does not prove semantic
compatibility. GM's existing exact revision rule is not weakened.

1. Freeze genuine baseline bytes of the accepted independently authored
   artifact, its declarations, manifest and supported dependency cohort from
   an actual qualification. Bind hashes to provenance, not a rebuilt
   approximation. Keep old signed artifact identity and source evidence.
2. Run the original bytes without recompilation against the new supported
   cohort and a newly added unrelated extension point. Check independent
   expected behavior, error/cancellation/receiver semantics, configuration,
   install and update. In addition, compile old caller and provider sources
   unchanged and compare actual public declarations. This is different proof.
3. Exercise the signed old ABI rejecting control at a new incompatible binding
   before evaluation/effect. Require an explicit new revision and migration
   when the semantic promise changes, not a permissive implicit cast.
4. Coordinate ordinary package baselines with #97's Foundation compatibility
   gate. Use its real published archive when available; a private retained
   artifact comparison is not public release compatibility. Do not edit
   protected baselines or claim a stable product SPI from this reference.

**Exit:** immutable old executable tested on a named compatible cohort,
unchanged old source conformance, explicit incompatible refusal and a version/
support matrix showing what is and is not promised. A candidate that cannot
maintain compatibility must either fix the demonstrated regression or declare
the real breaking transition, with the owner and migration recorded. Retain
old receipts only as old evidence, never as proof of new executable inputs.

**Retained baseline (observed 2026-12-13):** downloaded the actual successful
[main qualification artifact](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49047313705/artifacts/16647558246).
The archive SHA-256 is
`d642120ef34e6e9cc8cb7628792d7a3b844288aa638ec512dcad08d837c6a7b4`.
The independent author archive SHA-256
`d364aeb0c7ee5f22470064cf2288d23f2c3a3e09d0645d05dbfcbd9c496ba640`
and its 900-byte executable
`3646459cf41b2c44e7bf81904ca8e71e3181eb7d586d37101a698c2a987885a9`
match both the archive contents and the recorded Node 26/24 qualification.
The previous signed fixture identity and semantic declaration digest are also
recorded in the qualification source. The fixture retains the exact emitted
JavaScript and contribution JSON, not an approximate recompilation. Its old
registry/signature is not retained; each new run must sign the same executable
in its disposable registry and verify the captured module digest before use.
The paired legacy profile consumes the exact old declarations; the two-domain
profile uses the old executable with its explicitly selected Review-only
declaration alongside Quota. This tests executable and declared compatibility,
not reuse of the previous OCI digest or general release compatibility.

#### P0.3 — Dependency-aware standalone authoring

The current kit deliberately captures local TypeScript only, with no external
runtime imports. Preserve that smallest profile. Add a separately explicit
ordinary package-development profile for a useful external library dependency
only if the real authoring journey demonstrates the need.

1. Compare existing package-manager lock/install and esbuild bundle support with
   expanding the local-only compiler. Choose a pinned ordinary pure-JavaScript
   package with an independently useful behavior, transitive dependencies and
   a compatible license; record exact version, integrity and dependency graph.
   Do not implement a package manager or run arbitrary plugin build scripts.
2. Author in an external ordinary ESM project, install with the existing
   frozen-lock and no-script policy, check against only the pure owner
   contract and permitted declared dependencies. Use the existing compiler
   and bundler. Capture exact checked sources, lock, toolchain and produced
   bytes; validate the actual bundle's dependency closure.
3. Qualify the supported self-contained ESM artifact through existing EF
   capture, explicit binding, GM and LMU. No undeclared/external runtime
   resolution, native addon, ambient Host API, dynamic fetch dependency or
   new trust implication from bundling. Reject incomplete closure and wrong
   contract; a semantic mutant must fail even if types and bundling succeed.
4. Keep the developer loop small: edit, check, bundle, pack, qualify and
   correct errors from the external project. Record what is a local
   qualification key versus a real publisher key. Do not require authors to
   edit EF or copy Host internals.

**Exit:** standalone cold installation and useful dependency-backed execution
from the actual signed artifact, same supported runtime matrix, negative
closure/semantic controls and concise versioned instructions. Existing
local-only authoring remains qualified. Broader npm/native dependency and
build-system support needs its own selected profile.

**Selected first dependency cohort:** `strip-ansi@7.2.0` and its transitive
`ansi-regex@6.3.0`, already retained in the reviewed repository lock. An author
can reject decorated queue identities without normalizing them into allowed
identities. The owner continues to check exact queue membership. An explicit
CLI profile supplies the reviewed closure; no new package-manager abstraction,
user script execution or arbitrary manifest import. Ordinary pnpm resolves
metadata, a bounded check verifies exact packages, integrity and dependency
edges, and pnpm performs the frozen installation. Esbuild must report both
approved packages and no unauthorized runtime import; the compiler may read
their declarations but not other Host or authoring internals. The bundled
module retains actual MIT notices. Keep the existing local-only path and
its rejecting controls unchanged. A future dependency profile requires a
reviewed closure, not merely an arbitrary package name.

#### P1.4 — Persistent composition and reconstruction

First qualify the same selected multi-plugin composition with the existing
LMU PostgreSQL owner. Persist exact selected candidate, owner configuration
and stable installation/domain identity in the consuming project's authority
boundary; do not give EF a canonical state store. The preparation ports resolve
the original exact descriptor, not newest available release. Coordinate basis
changes and publication with the actual owning store; no local check followed
by an independent write. New sessions allocate fresh process-owned scratch
before building ports as #98 requires. Old cleanup debt is not erased.

Exercise active head B reconstruction in a new process with original committed
and rejected receipts, lost acknowledgement, stale basis, incompatible state,
disable/remove, missing retained candidate and independent sibling. Observe
useful invocation and original native ownership; distinguish orderly restart,
process crash and external resources. Use the existing LMU finite history
limits; no additional authority ledger or history rollover in EF.

For the browser, reuse LMU's published browser adapter after its exact cohort
is confirmed. Qualify the portable contribution/GM/browser storage seam
separately from Node OCI capture; do not claim a browser signed-code installer
unless that actual verification/executor profile is selected and exercised.
No new IndexedDB/PostgreSQL abstraction, full browser OCI implementation or
cross-device synchronization in this increment.

**First durable increment (stacked on P0):** use the same selected signed
inventory and literal Review/Quota descriptors through the public LMU
`./postgres` export. The ordinary project packet remains free of SQL peers.
A disposable external copy admits the exact unpatched 7.2.13 MikroORM peer
closure from the LMU owner lock and its actual registry integrity; the fixture
starts a private socket-only PostgreSQL 19.0 cluster using the existing owner
tool cohort. A finite immutable fixture inventory is not a production desired
state store. Each process reconstructs from the same verified facts and the
database's committed descriptor. Original creation, commit and rejection
receipts are checked across process exit; the separate Quota domain keeps its
head. The scenario explicitly refuses missing current candidate data, preserves
borrowed data, and tests disabled reconstruction without evaluation. No
arbitrary crash recovery or multi-machine failover is claimed. Broader crash
and lost-acknowledgement mechanisms remain the LMU owner's qualified profile;
only an actual joined result is new EF evidence.

**Exit:** exact installed durable profile with genuinely observed recovery
and current effects. Record selected target and actual store's remaining
limitations; defer unqualified browser execution explicitly.

#### P1.5 — Scale, measurements and limits

Use the existing scale plan and GM/LMU 259-entry witness. Distinguish
independent domains, connected graph size, global catalogue size and one
authenticated candidate window. ADR-0018 currently limits the last to 128
release rows, 128 coverage rows and 65,536 bytes. Do not enlarge those limits
merely to make a benchmark pass, or represent 1,000 metadata records as 1,000
verified executable artifacts.

Measure a finite actual signed selection within current bounds; initial and
replacement selection, plan diagnostics, selected-only activation and cleanup.
The first installed fixture records actual elapsed time, candidate capture
counts, selected closure sizes and resource release counts; these single
observations are not percentile benchmarks. Reuse the existing synthetic
planner qualification at 10/100/1,000 candidates rather than duplicating it. Separately measure deterministic synthetic GM graphs and independent
domains at 10/100/1,000 entries where the existing owner supports them.
Record actual graph shape, seed, machine, runtime, repeated samples, median,
p95, peak memory and affected closure counts. Use independent expected
outputs and enforce resource closure; retain genuine saturation/timeout
observations. For large catalogues, measure metadata independently of signed
window eligibility. Compare full recomputation before any caching or index
optimization. No unsupported scale claim or arbitrary performance gate.

The additional installed planner measurement selects 10, 50 and 100 explicit
synthetic roots with one shared required artifact, exact prior lock, and a
single authorized replacement. It checks deterministic input permutation,
unchanged sibling digests, conflicting shared version refusal, and the
65,536-byte/128-candidate envelope without relaxing it to obtain a passing
large row. Five samples per scenario record the actual WASM call count,
turns, elapsed times, median, p95 and memory. The 100-root row may exceed the
encoded input budget; if so the required result is a byte-budget refusal
before WASM, not a larger advertised supported window. These are metadata
and planner measurements, not counts of independently executing signed
plugins. The existing native two-domain, LMU graph and 10/100/1,000 candidate
measurements retain their separate meanings.

**Exit:** reproducible report with machine/profile and measured limits; correct
behavior or typed bounded refusal, no silent partial result. Optimize only a
measured bottleneck in its existing owner, with before/after comparable
evidence. Additional 10k/100k catalogue-service profiles are conditional on
actual catalogue owner scope and need not block the bounded result.

#### P1.6 — Integration and diagnostics

Use two independently wired references and the author journey to count
manual steps, maintained glue, repeated code, error clarity and dependency
closure. Do not infer human time-to-first-plugin from a CI duration. Provide
a short start/choose/update/recover guide for each qualified profile, owner
responsibility table, exact cohort, and safe diagnostic examples for the
actual error types. Keep planning refusal, compatibility, authorization,
publication outcome, retained work and physical cleanup distinct. Report
bounded identities and actionable refusal context, not raw command output,
credentials or arbitrary upstream errors.

If repeated neutral glue is established, extract the smallest existing
owner-local helper; keep the ordinary pure author path free of infrastructure.
A new production package requires its actual admission and a concrete repeated
mechanism, not this estimate. Check guide with source-hidden cold consumer;
a real human usability study remains a separate measured claim.

The cold source packet also records its actual editable file count and
nonblank source lines from the strict compiler input list. It does not infer
human development time from build duration. Keep the installed author,
ordinary project and optional durable project reports separate and use the
existing guides for explicit steps and diagnostic outcomes.

**Exit:** second independently wired consumer, no private imports or duplicated
authority, usable documented errors and exact passing cold route.

#### Delivery, parallel lanes and planning estimates

| Phase | Handwritten code / qualification LOC | Complexity / target reliability / confidence |
| --- | --- | --- |
| P0.1 | 300–700 / 500–1,400 | 7 / 9 / 7 |
| P0.2 | 100–350 / 200–650 | 5 / 9 / 7 |
| P0.3 | 200–500 / 350–900 | 6 / 9 / 6 |
| P1.4 | 200–500 / 350–1,000 | 7 / 9 / 5 |
| P1.5 | 50–250 / 200–600 | 5 / 8 / 7 |
| P1.6 | 150–400 / 150–400 | 4 / 9 / 7 |

These are planning ranges, excluding docs, generated evidence, release changes,
and concrete product code. Reliability is a target, not measured probability.
One integration writer owns shared fixture contracts, source boundaries,
qualification campaign, lock/cohort and evidence. P0.1 establishes the
topology first; P0.2 baseline capture and P0.3 dependency research/isolated
spikes can run independently. P1.4 consumes the proven topology; P1.5 can
measure existing owner profiles independently; P1.6 follows observed repeated
glue. Avoid simultaneous writers on a shared source or release file.

Review the plan from semantic compatibility, graph/lifetime, authority/custody,
and developer ergonomics perspectives. Reject a requirement whose observation
is already proved by the unchanged owner or outside the selected contract.
Publish incremental commits promptly. Review the actual changed source and
negative controls, then run the existing strict installed-package, source
dependency, docs, security, native and browser gates applicable to the claimed
profile. Renew admission only from actual matching successful producer evidence.
Merge through the existing authorized route on the reviewed head with required
checks unchanged, and verify resulting main. Prefer a reviewed, green P0
increment before the durable integration wave: the latter needs its own
PostgreSQL peer and native runner qualification. Do not claim the whole
programme complete from the first merge. Browser artifact verification and
larger active graph measurements are explicitly separate evidence. Draft, unexecuted experiments,
queued/skipped checks and source existence are not completion evidence.

**Initial plan review (source inspection, not independent executable evidence):**
The first pass found the literal one-provider selection and separate C6a
operation qualification; the revised scope reuses both rather than writing a
universal composition engine. The second pass found LMU's existing connected
graph and browser durability, so these are not missing mechanisms; new work
qualifies their actual EF consumer join. The third pass separated frozen old
bytes from source recompilation, a new domain from a coherent closure,
package support from product SPI, and browser durability from browser artifact
verification. The draft must still receive actual source-level review and
executed qualification. Local toolchain execution is not available in the
current connector session; hosted results must establish the claimed checks.

### Author contract and independent development, 2026-12-12

**Current owner assignment:** deepen and implement the pre-adoption author
contract and independent developer journey. Record alternatives, focused
experiments, implementation steps and repeated review in this Draft PR. The
owner explicitly permits breaking changes now, before plugin adoption, to
remove avoidable coupling. Keep the existing product-neutral owners and exact
current compatibility rules. This assignment does not integrate real products
or publish an unqualified stable product SPI.

**Outcome:** an ordinary independent author can obtain the selected contract
and a reproducible development kit, implement useful behavior without TEST
instrumentation, check and pack their own source, install the resulting exact
artifact in the existing disposable Host, and exercise A-to-B replacement,
refusal and cleanup without editing EF fixtures or cloning EF source.

**Implementation and source qualification:** complete for the selected private
Review/Quota profile. S11 records a final-head TEST barrier-order defect and its
controlled correction. The superseding hosted campaign `49007981385` passed on
`e6de1d5727c1585e09694c6bdeefc90722acd4e6`, including both selected runtimes.
Its actual delivered kit is byte-identical to the independently qualified R3.
Five genuine collector proofs replace the preceding source-bound receipts.
The exact final head, authenticated package admission, protected delivery and
resulting-main verification are recorded in
[PR #93](https://github.com/agent-teams-ai/extension-foundation/pull/93).
Public product-SPI admission and registry publication keep their separate exits.

#### Selected baseline and shared ownership

- EF main: `fc814fd2e22fb083850db8c5206738c497acda87`.
- GM core/assembly `0.8.0`, Effect adapter `0.1.2`, Effect `4.1.4`.
- The composed consumer retains its already qualified LMU `0.2.0` archive,
  SHA-256 `2f1120f039a40f92aff15c9d1857b9772b054a509f17802a93d4bce82ae94e05`.
  It is not today's LMU main or a pending PR build.
- [LMU #69](https://github.com/agent-teams-ai/live-module-updates/pull/69)
  owns its role-aware API, emitted-JS baseline and bounded-history work.
  Its moving head is not a dependency upgrade or passed evidence for EF.
  Do not duplicate those mechanisms or resume Runtime/Custody Keeper here.
- One integration owner controls root manifests, workflows, shared source
  inventories, documentation, admission records and PR delivery. Contract
  and author-tooling implementation lanes own disjoint paths; an independent
  reviewer exercises the external route and the owner joins.

#### Decisions and experiments before expansion

| Question | Existing fact and selected narrow direction | Discriminating evidence |
| --- | --- | --- |
| Pure author dependency closure | Keep the semantic Review/Quota contract independent of EF, GM, Host and Node. Declaration authoring uses the existing EF root carrier in its separate development profile. | Compile and install the actual contract archive with no framework or implementation dependency; a dependency-leaking alternative must fail. |
| One carrier authority | Core already implements schema-2 `PointContribution`. Remove redundant current handwritten carrier types without changing historical bytes or inventing another manifest. | Exact installed core types and negative operation/payload/reference cases. An alias that leaks EF into the pure root is rejected. |
| Canonical owner identities | One source per semantic identity, not one ID/revision for all layers. GM capability and LMU invocation facade have different shapes. | Wrong EF tuple, GM descriptor or LMU facade revision refuses at its actual seam before evaluation/effect. |
| Ordinary author versus TEST witness | Existing signed authors carry `efReviewWitness`; an external author must not implement that global. Separate owner semantic cases from fixture-only observations. | A plain author passes the same 11 Review plus 3 Quota semantics; a type-correct wrong-unit author fails. Host-owned observations witness actual evaluation/effects. |
| External entry | Prefer a generated owner-specific private development kit and ordinary project scripts, delegating existing functions. A repository-only source flag does not close the checkout gap. | Copy the kit outside source, remove access to producer files, compile/check/pack/install the author's own input and run the existing lifecycle. |
| New tooling surface | No sixth production package, generic SDK, production subpath or CLI is selected. Existing root exports and package admission remain effective. | The real package policy continues rejecting production exports without admission. The kit is a private development/qualification artifact. |
| Compatibility | Apply caller/provider/Host role rules and preserve CMS exact revision rules. Optional input does not automatically mean compatible. | Meaningful unchanged consumer/implementer assertions and source-bound archive checks; reuse existing Foundation capability where applicable. |
| Release claim | Prepare exact package/profile/export/support and promotion mapping; do not infer stable publication from a private archive. | Qualified bytes, reproducible kit, clear support limits and applicable package evidence; actual product-point and public publication gates remain distinct. |

The useful product C6b candidate is already manifest-summary. Do not invent
another product point or repeat its accepted policy choices. Review/Quota
qualification does not automatically establish that different semantic SPI.
The current real-product exclusion remains in force.

#### Ordered implementation and acceptance

| Step | Owned changes and reuse | Completion condition |
| --- | --- | --- |
| A1: contract separation | Current candidate-envelope aliases, Review/Quota semantic/declaration files and narrow CMS descriptor. Preserve core matcher and exact wire semantics. | Actual contract-only install stays pure; declaration profile consumes the existing core type; identities and facade mapping are explicit. |
| A2: standalone author route | Existing author-project/author-host functions, shared semantic oracle, generated private kit and plain starter. Reuse qualified finite command owners. | An external source input needs neither EF checkout nor TEST globals; useful and intentionally wrong authors are distinguished. |
| A3: actual installed composition | Existing composed Host, verified artifact, GM/Effect scopes and retained LMU operation. | Own packed implementation installs and invokes; incompatible candidate refuses; A is retained across B; selected disable/remove/restart/cleanup witnesses remain meaningful. |
| A4: public contract packet | Current plan, OD-003, operation guidance, package author guide and source-backed research. | Existing versus proposed obligations, role/change matrix, reader/schema rules, state/lifetime applicability and precise release dependencies are explicit. |
| A5: delivery qualification | Existing source inventory, package campaign, authenticated admission, Docs Protocol and native/installed gates. | Exact final source and artifacts are qualified; independent review findings are fixed; queued/skipped checks are not PASS. |

For finite external JS/TS commands, use node-or-bun or the existing qualified
delegating runner. Do not add runtime detection, shell command interpolation or
a second generic process runner. Retained receipts and immutable input archives
are not rewritten to make a changed source look previously qualified.

Current implementation lanes:

- Contract lane: candidate-envelope/review semantic and declaration source plus
  the composed consumer's descriptor/facade mapping.
- Author lane: author project/Host packaging, semantic conformance and external
  kit input/output route.
- Integration owner: governed documentation, root scripts/workflows, dependency
  and source profiles, authentic admission and exact-head delivery.
- Independent review: declaration closure, useful negative controls, ownership,
  external first-use and final source review; no reviewer auto-assignment.

#### Scope, estimates and review sequence

Keep ordinary synchronous Review/Quota semantics for the first route. No new
business state migration, arbitrary transport, hostile-code isolation profile,
UI renderer, catalog service, universal context, resolver, lifecycle engine or
public package release is added. State/receipt obligations apply only to the
selected actual effect/Host profile; stateless authors do not implement a ledger.

Initial estimate for one owner contract family and the existing Node/ESM Host:
no new EF/GM/LMU core mechanism; approximately 200–500 development/helper lines,
500–1,000 maintained qualification lines and 350–650 documentation lines, to be
revised after experiments. These overlap existing code moves and must not be
summed with completed R1–R6 or LMU #69. Price confidence is 5/10; expected
engineering reliability 9/10, complexity 5/10. This is not a release deadline,
human DX measurement or a commitment to all runtimes.

Review order: compare credible alternatives and falsifying experiments; review
the scoped plan before integration; implement disjoint lanes; run focused
contract/author checks; execute the actual external installed journey; review
all changed code and evidence independently; fix material findings and repeat
affected acceptance; run required final-head gates and inspect the resulting
delivery state. Record failed experiments and scope limits as well as passes.

Implementation is published in [PR #93](https://github.com/agent-teams-ai/extension-foundation/pull/93),
source snapshot `3ee97983b8f39f746ea0a5ad19c2c87d114cd883`. The maintained R2
kit campaign passed in 94.7 seconds; a separate reviewer then completed cold
first use with the entire producer workspace hidden. The unchanged independent
two-file author passed all 14 semantic cases, signed installed replacement and
a distinct disabled-restart process. A type-correct wrong-unit helper failed
the actual command without producing a successful receipt. Both independent
technical reviews approved their scopes after the material findings were fixed.
The research records exact artifact identities, limits and subsequent hosted
qualification and admission outcomes.

The source successor `8090397ac6a74ab8a673aae4f49913a99eb98d23` subsequently
passed [push package qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49004110422),
including the standalone kit, native executor and retained Node 24 archives.
Its genuine collector supplies all five admission updates. Authenticated
[package admission](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49006166359/job/150734158379)
then passed on metadata candidate `d89369121a15892ca8a0644d8fe1ea65ce7b35a5`.
The delivered kit
differs from independently checked R2 only in `README.md`; its corrected guide
navigation was inspected in the actual uploaded archive. Final PR and
resulting-main checks remain distinct delivery observations.

The [author contract research and release packet](../research/plugin-author-contracts-and-independent-development.md)
records the selected alternatives, strict dependency-leak falsifier,
multi-file author experiment, stock Foundation baseline refusal, role/change
matrix, implementation acceptance and public-release exits. The standalone
route uses a bounded local TypeScript graph and the existing esbuild after
strict compilation; a self-contained artifact does not require a single-file
author project. An independent reviewer exercises the kit with producer source
hidden. These design experiments are not final candidate qualification.

Its [concrete pre-adoption decisions](../research/plugin-author-contracts-and-independent-development.md#concrete-pre-adoption-identity-and-compatibility-decisions)
also preserve the already admitted five package names and exports, select a
recommended initial `0.1.0` / single-minor-family policy and migration-before-removal
rule, and identify the actual Manifest Summary semantic candidate. Registry
rights, the product owner's permanent namespace/point identity and actual
publication/product evidence have explicit remaining owners; they are not
silently supplied by fixture naming or a private qualification result.

**Owner assignment extended 2026-12-12:** finish the remaining non-product plugin
foundation directions, starting with **basic contracts and composition** before
the other implementation increments. Prepare for many independently authored
modules, plugins and consuming projects. Use the existing Get Modular assembly,
its Effect integration and the complete Live Module Updates operation through
their public contracts. Qualify realistic disposable consumers; real product
integration, the catalog service and changes owned by the other module executor
remain outside this assignment. Research and refine insufficiently specified
parts before implementing them. Preserve SOLID, Clean Architecture, feature
ownership and one implementation per shared mechanism.

This section is the current execution entrypoint. The prior private baseline at
`e678ae76e7e3207c8641340930cbb75d3fcd36c3` and the dated coverage below retain
their narrower claims. R1–R6 functional qualification and protected delivery
subsequently completed on main `9aeaf93c`; the source and delivery coordinates
below remain distinct. The completed bounded correction in
[PR #92](https://github.com/agent-teams-ai/extension-foundation/pull/92)
addressed native-command failure diagnostics and actual close settlement. The
current author-contract assignment is PR #93 above. The two historical R6
failure causes remain unproven. None of these private records admits a stable
public SPI, production Host or public release.

### Remaining execution programme, 2026-12-12

One integration owner controls this plan, package/public entries, dependency
locks, source profiles, workflows, admission records and PR delivery. Parallel
writers own disjoint implementation or qualification paths; exact shared inputs
are integrated before a dependent writer consumes them. R1 delivered through
`feat/plugin-contracts-composition-20261212` and PR #90; R2–R6 delivered through
`feat/plugin-readiness-20261212` and PR #91. The heading above is retained for
existing incoming links. Each row records a coherent completed functional
outcome; the current diagnostic correction is identified separately below.

| Order and outcome | Owner, reuse and allowed change | Exit evidence and current state |
| --- | --- | --- |
| R1: contracts and composition | EF contribution matching and owner-authored contract examples; outer test Host consumes actual GM assembly, its Effect adapter and LMU. Start in `packages/core`, existing packed consumers and their qualification route. Keep production EF independent of GM, Effect and LMU. | **Complete on main `3a50844e`.** Explicit exact point/payload revisions N and N+1 coexist without inferred conversion in both core and planner; two independently authored implementations of one contract; contract-only installation and incompatible update; actual LMU A-to-B operation with admitted A retained, sibling work, disable/remove and orderly checkpoint reconstruction in a fresh Host process. Source-bound admission and independent review passed; PR #90 merged with an identical reviewed tree, and every resulting-main workflow completed successfully. |
| R2: authoritative candidates and dependency planning | Existing catalog/TUF and PubGrub packages; one signed bounded candidate universe bound to its snapshot. ADR-0018 owns the scoped schema/profile extension of OD-002. | **Complete on main `9aeaf93c`; source qualified at `6ea50c4d`.** Signed candidates drive the actual lower-version dependency diamond; complete captured-artifact matching precedes planning. Actual retained schema-1 readers and five migration processes preserve bootstrap/checkpoint and refuse incompatible representations. |
| R3: supported artifact/executor seam | Existing artifact verification and finite Extism/Wasmtime execution owner; ADR-0019 owns the exact byte/ABI/target binding. | **Complete on main `9aeaf93c`; source qualified at `6ea50c4d`.** Nineteen native tests passed. Installed Node 26 and 24 consumers each captured 15 signed modules, checked 13 capture refusals and ran 25 native commands, including useful output, current receiver denial, exhaustion and observed exit. |
| R4: aggregate resource and recovery profile | Consumer-owned test Host, native resource owner, GM/Effect scopes and LMU operation; no second updater, generic supervisor or canonical store in EF. | **Complete on main `9aeaf93c`; combined Node 26/24 qualification and independent source review passed at `6ea50c4d`.** Shared capacity, actual open failure, retained cleanup debt, finite history, 16 replacements and active fresh-process renewal preserve owner data, original receipts and authority. |
| R5: catalog trust custody and recovery readiness | Official TUF reader plus the finite test Host persistence adapter; OD-002 retains production clock, checkpoint, bootstrap and publication policy. | **Complete on main `9aeaf93c`; combined qualification and independent source review passed at `6ea50c4d`.** Thirty-five distinct child processes exercise serialization, five physical interruption boundaries, sealed recovery, current backup restore and 16 custody refusals. The reviewed restore operation ID defect is covered by an installed regression. |
| R6: author experience and release readiness | Existing package guides, independent packed authors, current plan and supported-profile documentation. Reuse Foundation checks and current package-admission mechanism. | **Functional route delivered on main `9aeaf93c`; guide, cold contract-only author and independent signed walkthrough passed.** The guide declares exact private formats, migration, finite support boundaries and actionable refusal handling. A separate executor completed the maintained sign/install/invoke/update route against the same `6ea50c4d` source inventory; the two earlier local failures remain recorded below. |

R1 reuses the existing schema-2 carrier and exact revision semantics. A Host
may explicitly list more than one exact point/payload revision; this is not a
range, automatic conversion, or a promise that one revision implements another.
Reject duplicate complete identities, preflight the whole batch before trusted
payload predicates, preserve optional omission and expose no selected prefix
on refusal. Contract package version, payload revision, immutable artifact,
installation, generation and current effect authority remain separate facts.

For the composed R1 consumer, metadata admission precedes factory evaluation.
Use Get Modular's public declaration/assembly mechanism, the existing Effect
adapter and scoped lifetime, and LMU's actual update operation. The Host supplies
literal implementation bindings, current authority and retained state. Prove a
useful A invocation held across selection of B, incompatible B refusal without
damaging A, unrelated useful work, exact-generation retirement, disabling fresh
admission, removal after drain and applicable restart recovery. A Promise
settlement or cooperative close report alone is not physical cleanup evidence.
Do not copy an LMU test algorithm into another production coordinator. The
first consumer uses the exact retained private LMU 0.2.0 archive and ordinary
`createUpdateRuntime` ports, with one consumer-owned Effect generation scope.
This is a new consumer qualification; LMU's native Effect integration remains
proposed. Its orderly disabled-checkpoint reconstruction in a fresh process is not crash durability,
the PostgreSQL authority profile or a substitute for R4 recovery evidence.

The first process drains both generations and removes their owned files before
writing its disabled checkpoint and exiting. A separate process uses the same
Host bootstrap, restores the original head and publication receipt, and refuses
before compatibility, preparation or provider evaluation. An independent outer
oracle supplies the exact expected history; the reader does not manufacture it
from the saved bytes. Generation A uses the author's signed default settings;
B uses an explicit Host setting captured in its closure identity. This tests
code replacement together with a declared configuration change, without claiming
that different contract implementations should have different semantics.

On 2026-12-12 a separate author task produced the alternate implementation from
only the public review contract and candidate-envelope contract, without access
to the original implementation or conformance tests. Their source SHA-256 inputs
were `187bbc86331b1e6c8cfa8ea24636d7369aa42929c68e71be4352d0071c2b6e04`
and `d1a906299ea27e8fe45cfdd6a8a89a91258c7e89d9bae88ff904be9548a18808`.
The alternate source was
`d49b46af947bd93a23113e0e39d6a10616ca5584236f63f183d19d5014f631b8`.
That observed authoring process establishes its independent origin; different
archive hashes alone do not. The existing installed harness independently
checks both actual signed implementations against the same fourteen semantic
cases. Public SPI admission remains separate from these private TEST contracts.

The first focused checks are the core feature tests/typecheck, the installed
contract/author consumer and the actual composed lifecycle campaign. Final
delivery runs the affected existing architecture, package, documentation,
security and runtime gates, refreshes genuine package-admission evidence,
reviews the exact head, merges through the existing owner route and verifies
the resulting main. A pending job, omitted suite, old receipt or proposed
decision is not a passed exit criterion. Keep completed evidence bound to its
actual source and selected profile.

The R1 [producer run 48916691445](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48916691445)
passed on source `c5b19ed37bcbe7eacafa34e56173f799e55ecf94`, including the
independently installed Node 26/24 consumers, actual Chromium planner and
identical artifact checks across the two Node runtimes. Its completed collector
supplied all five then-current package-admission records. The closed source input
digest is `sha256:2c21acfe188d468f1365ab6e7d321684ec6f663b6fd02023da03b2cab7308a68`.
The source review found no remaining blocking R1 issue. Admission metadata and
this evidence note do not change the qualified executable input closure; the
final PR gates passed at `2f57da3684bd14a34b26b7ddebab5e28f92c70a9`.
[PR #90](https://github.com/agent-teams-ai/extension-foundation/pull/90) merged
as `3a50844eda4bb8be93650f5a296095754381d21b` with the identical reviewed tree.
Resulting-main [CI](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48919109017),
[Documentation Protocol](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48919109252),
[Package conformance](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48919109067)
and [Plugin qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48919109022)
all completed successfully. No queued or skipped profile substitutes for this
R1 delivery record. R2–R6 delivery is recorded in
[PR #91](https://github.com/agent-teams-ai/extension-foundation/pull/91).

### R2–R6 source checkpoint, 2026-12-12

The R2/R3 source `b364014c244d075640dd29c223b0d133654a058f` completed
[package production and collection](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48922963764)
and [all selected plugin profiles](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48922963777).
The native job ran 17 library tests and two real CLI tests, with no ignored tests.
Both installed Node runtimes produced the same native observations from the
same retained archive, native executable and fixed corpus. The source inventory
was `sha256:7b7efdf17cef487a341b32a89d5e1c4a9fb9b4a10b443cebc1cb062643aa0fca`.
Those completed records qualify that source only. The combined source below
adds R4/R5 and the final guide, with a new completed producer and five admissions.

The final local R4 campaign completed the existing signed installed route in
175.565 seconds. Five separate processes covered the original R1 journey,
disabled reconstruction, aggregate limits, 16 replacements and active renewal.
The actual exclusive-open failure returned its semaphore permit without
evaluation; the separate failed-close case retained its original readable FD,
occupied permit and incomplete cleanup. The healthy repeated process physically
closed 17 generation files before its enabled checkpoint reached a new process.
The new process preserved all 16 original receipts, required a new grant for a
protected effect and advanced to 17 receipts through an ordinary LMU update.

The final local R5 campaign used 35 distinct child processes: five deliberately
exited, 16 refused custody, ten completed operations, two initialized and two
created backups. Existing 14 TUF checks and five actual schema-migration
processes also passed. Fresh restore and sealed recovery requested the official
TUF timestamp; an unsealed interruption retained the actual advanced timestamp
version 9. Independent review found and closed a restore path with a reused ID that
could return a historical receipt before verification. Its regression refuses
before copying or network access, while ordinary refresh receipt replay remains
idempotent. This qualifies process interruption, with no power-loss claim.

Independent technical reviews found no remaining blocking R3, R4 or R5 source
issue. The separate cold author installed only the contract archive, observed a
real wrong-signature `TS2322` with no emitted output, corrected the signature and
compiled against installed declarations without provider sources or Node
ambient declarations.

The combined source `6ea50c4d7bcd035c6a4ff5879e4a30c4bc9ad061` completed
[package production and collection](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48925281462)
and both [push](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48925281465)
and [PR plugin qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48925285868).
The producer qualified installed Node 26 and 24, actual Chromium planning,
signed native execution, aggregate lifecycle and catalog custody. Plugin jobs
also passed actual native, Desktop, Harbor and GHCR profiles with physical
process exit, empty staging and fixture-package cleanup observations. All five
admissions now reference the completed producer job `150474163713`, proof steps
22 through 26, rather than the earlier R1 or R2/R3 receipts.

The closed inventory contains 343 source files and has digest
`sha256:2aac81b69d227ec493e3698b227cb0fc22f2e7b9497a1e6f3e5158f546d3f0b5`.
Its workflow digest is
`sha256:48e86cac0b279ce529cc7042c54d730822ac7bd00853e6c649ff510531429962`.
All five conformance fingerprints were independently recomputed against the
completed collector records. Updating admission coordinates and this evidence
note does not change the qualified executable inventory. Online authentication
of those records remains an actual final-head CI gate.

The separate R6 executor followed the guide's normal catalog and Node planner
producers, then completed the unchanged installed signed-author/update campaign
in 184.720 seconds. This was a new execution, not the earlier R4 report. Its
corrected cold author's source matches the independently authored implementation
used by the installed route, and its emitted bytes match the signed replacement.
The new report passed 28 author semantics, 20 preflight refusals with no
evaluation or effect, incompatible revision refusal and an actual committed
GM/Effect/LMU A-to-B update with two evaluations, one effect and two owned files
removed. Five distinct process observations include disabled reconstruction,
aggregate limits, 16 replacements and active renewal from 16 to 17 receipts.
The first normal artifact attempt failed in the
negative `tampered-target` child; a diagnostic repeat failed earlier in
`wrong-scope` with an unexpected native-command refusal. Both failures remain
recorded with their original logs. A final observation-only native-process
trace and built-in test reporter completed the original assertions without
changing package source, trust flags, timeouts or expected outcomes. The cause
of the two earlier failures is unproven; reclaimed temporary disk space is not
a demonstrated diagnosis. Native Wasm execution is supported by the completed
Node 26/24 CI evidence, not claimed from this local author walkthrough.

Independent final review and applicable final-head checks completed at
`ee8e64981a1a585ec9c8dbf8dd188deeeaf5550b`.
[PR #91](https://github.com/agent-teams-ai/extension-foundation/pull/91) merged as
`9aeaf93c0fbf3be46a401a2b07de9b2f0dd752ac`, with the identical reviewed tree
`5e5f7ce63cf6f0cdfe52e6f82d016d339f9ffce7`. All applicable resulting-main
workflows completed successfully:
[CI](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48928185985),
[Package conformance](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48928185981),
[Plugin qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48928185997),
[Documentation Protocol](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48928186429)
and [CodeQL](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48928185605).
The standalone admission job was skipped by its push-event condition; genuine
five-package admission passed on the reviewed PR and in main's full topology.
These completed delivery coordinates do not change the `6ea50c4d` executable
source qualification or diagnose the two historical local failures.

### Current readiness and bounded follow-up, 2026-12-12

The owner requested a further end-to-end check of the remaining plugin plans.
The review includes A0–A6, E0–E6, C0–C6, P1–P6 and OD-001/002/003, rather than
only the R1–R6 table. OD-001's ownership/topology choice is resolved; its planned
catalog service is a distinct owner implementation. The following status is
current at `9aeaf93c`; dated evidence below keeps its original scope.

| Area | Delivered or decided | Work that actually remains |
| --- | --- | --- |
| Private foundation R1–R6 | Five admitted private libraries; actual contract/GM/Effect/LMU consumers, authoritative finite planning, signed native execution, aggregate/custody recovery and independent author route; reviewed merge and resulting-main gates passed | Preserve each profile's bounds and qualify changed executable inputs again. The historical local R6 failures still have unproven causes |
| Native command failure and settlement | PR #92 implements finite safe failure facts, actual child close settlement and bounded installed-campaign reporting; source `6fa37357` passed the existing Node 26/24 qualification | Final-head admission and delivery coordinates are maintained in PR #92; the historical R6 causes remain unproven |
| Scale and author productivity | Bounded planner and cold installed author route are qualified | The larger catalog/graph measurements and human time-to-first-plugin/glue measurements below remain unqualified. Establish their profile and measured budgets; do not infer them from a passing walkthrough |
| Catalog service and production trust | OD-001 topology and ADR-0017/0018 strict readers are selected; R5 qualifies finite TEST custody/recovery | Catalog owner still needs canonical writer/publication, production keys/quorum, cache/checkpoint/clock policy and operational backup/RPO/RTO under OD-002 |
| Public SPI and product Host | Private package admission and owner-defined reference contracts are delivered | OD-003/C6b still require applicable public admission, compatibility/support/migration policy, production authority/state integration and real product evidence |
| Additional target, UI and state profiles | Portable browser consumers, Linux Desktop/native and retained LMU PostgreSQL recovery have named evidence | Full browser installation, other native OS targets, production containment, additional UI continuity, migrations and fleet/stream guarantees need their actual selected owner profile and qualification |

The correction is recorded in [PR #92](https://github.com/agent-teams-ai/extension-foundation/pull/92)
on `fix/native-artifact-failure-diagnostics-20261212`. Keep
this correction inside the existing Node native-process binary-custody exception;
no generic runner, subprocess framework, production Host, public SPI or new
package is selected. Preserve the existing artifact refusal codes and fixed
messages. Add bounded immutable native failure facts without raw command output,
arguments or upstream error chains. Distinguish a successful signal request
from observed termination, and settle the asynchronous capture on actual child
close; synchronous launch setup failures have no child to await. Preserve the
existing timeout budget and termination policy.

Use focused actual-child cases in the existing native-process tests and the
maintained installed signed-artifact campaign. Their purpose is to qualify
failure facts and completion/cleanup at the real boundary, followed by refreshed
source-bound admission, exact-head review, existing gates and resulting-main
verification. This correction can establish those contracts; it does not by
itself establish the causes of the two historical R6 failures. A successful
retry is not a causal diagnosis, and the historical uncertainty must remain
visible unless direct evidence resolves it.

The initial incremental estimate is 60–120 production/integration LOC and
100–180 test/fixture LOC, excluding documentation, generated output and renewed
evidence. Complexity / reliability target / confidence is 3 / 9 / 8 within this
finite profile. These are engineering planning estimates, not measured reliability
or code quotas. Reuse the existing campaign rather than adding another readiness
framework or roadmap.

**Qualified correction source:** `6fa373578378d2e00cfd9c760754f2e69a958473`.
The completed [package producer](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48976655964/job/150639570393)
and [evidence collector](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48976655964/job/150642306458)
both passed. The 343-file source inventory digest is
`sha256:32c48b3a1a8ceac06d985a75be16b689c7ae82da7648a486b0b5c0846da46e34`;
the unchanged workflow digest is
`sha256:48e86cac0b279ce529cc7042c54d730822ac7bd00853e6c649ff510531429962`.
These identities were independently recomputed from the exact Git blobs.

Node 26.12.1 and 24.22.3 each passed all seven actual-child diagnostic/custody
controls and the installed signed-artifact route. Each runtime's outer report
retained the controlled `artifact.signature` refusal with native exit code 1
and `origin: "assertion-actual"`; the original child failure remained a failure.
The ordinary successful route, strict installed declarations, composed author
journey and signed Wasm route passed, and the producer required identical tested
archives across the runtimes. The Node artifact archive digest is
`sha256:25607419e2d65cc23b2c825999446a4385b86199eb90559e8c4c84eceec5d5a1`.
All five admission references are renewed from the collector's genuine proof
steps 22–26; policy scope and required checks are unchanged.

Independent production, reporting and documentation reviews accepted the
correction. The reporting review's additional finding was fixed: a direct
signature failure during good verification cannot stand in for the intended
assertion-origin regression. This source qualification does not diagnose the
two earlier R6 failures. Final-head checks, authorized merge and resulting-main
verification remain separate delivery evidence, recorded in PR #92.

For the remaining scale work, ADR-0018 still bounds the current signed universe
to 128 coverage rows, 128 release rows and 65,536 bytes. The later 10k/100k catalog
and 10/100/1,000 installed-graph tiers are candidate qualifications, not current
capacity. Measure the admitted profile first; a larger profile needs its explicit
input, ownership and evidence boundaries. The R6 execution time is not human
author productivity. The production and additional-profile rows remain planned
work with concrete owners; completion of this private correction does not close
them.

### R2 implementation handoff

The next private profile keeps the five existing package owners.
[ADR-0018](../decisions/0018-signed-bounded-catalog-candidates.md) records the
scoped catalog schema change, also linked from OD-002. It does not supersede
unrelated package ownership or alter earlier accepted decision bytes. Use one current schema rather than a permanent dual
reader. The application schema and TUF metadata versions remain distinct.

The signed schema-2 snapshot adds a finite candidate window with an identity,
one execution target, explicit completeness and covered plugin/namespace
queries. Covered plugins may have zero release candidates. Preserve the
65,536-byte catalog limit; bound both covered identities and release rows at
128. Covered plugin identities are unique, with one namespace per identity.
Multiple versions of one plugin are allowed; duplicate complete release
identities or a release outside its declared namespace refuse. The catalog
does not acquire a SemVer dependency: version solving stays with the existing
planner. Completeness describes this declared finite window, not every version
ever published by an authority.

Choose the authority once from the root query and read it once. Check every
covered query against that same routing policy, including empty candidate
sets. Separately require the exact root query's identity and namespace in the
window, and compare its target with the Host's requested target. An entry
assigned to another authority refuses without reading a second
source or falling back. Exact single-release lookup requires the requested
version; it never silently chooses the first or newest row. Candidate selection
retains active/deprecated rows, reports moderation exclusions, and preserves
coverage when every version of a plugin is excluded. Catalog state does not
become a Host permission or a grant.

The resolver retains authority, authenticated snapshot digest and signed window
ID/target/completeness/coverage. Those exact facts become planner inputs.
The installed Host captures the exact eligible signed artifacts and their
inert release manifests before planning. Compare the full set of immutable
catalog descriptors with captured publisher, repository, digest, target,
plugin and version facts. Missing, extra, duplicated or mismatched captures
cannot become a complete planner input. Reuse the existing planner outcomes:
missing coverage is incomplete input; a demanded root/dependency with a covered
empty set or a complete incompatible dependency graph is unsatisfiable. An
unrelated covered empty set does not make an otherwise valid plan fail.
An artifact acquisition or
trust failure is never swallowed to continue with a smaller universe.

Extend the existing signed catalog/artifact consumer with five actual releases:
A2 requires D2, A1 requires D1, B1 requires D1, and both D versions are available.
Roots A and B must select A1/B1/D1 through the actual WASM solver. Only those
three captured modules execute; the other two remain inert. The useful result,
selected identities and effect ledger have handwritten expectations. Reuse
these same artifacts for incomplete coverage, conflicting roots, moderation,
wrong namespace/authority/target, absent capture and budget controls. Keep the
existing signature/target-tamper and installed public-entry checks. Omit A2 in
the absent-capture control: even an ultimately unselected candidate must not
silently disappear from the signed complete universe.

Private migration uses the actual retained R1 catalog and Node catalog archives
as a cold old-reader oracle, preserves their real checkpoint/cache and replaces
the private writer/reader cohort together. Advance the distinct catalog/TUF
versions: unchanged catalog version with new schema bytes refuses equivocation,
and the next signed catalog version succeeds. Preserve trusted bootstrap, metadata and checkpoint
history; deleting them to admit schema 2 would discard rollback protection.
The old reader rejects schema 2 and the new reader rejects schema 1. This is a
documented private cohort transition, not a stable public compatibility promise.

### Reviewed R3 execution handoff

[ADR-0019](../decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md)
selects the explicit verified-Wasm capture and the separate finite native TEST
consumer. Root owns `packages/node-artifact`, the installed signed campaign,
workflow, source profiles and admission records. A separate writer owns only
`fixtures/extism-native-profile`: its locked crates, mature Wasm preflight,
executor, fixed corpus and retained native witnesses. The native interface and
signed target are fixed before either writer implements the join.

Reuse the existing finite `runFile` and registry publisher. Sign compiled corpus
modules; the Host passes captured bytes and their module digest, with a current
authority check before launch and a protected receiver check after compute.
Require native useful vectors 7+3=10, 0+0=0, 4294967295+1=4294967296 and
4294967295+4294967295=8589934590. A digest substitution, incompatible ABI,
initializer, nonzero status, wrong output and finite fuel exhaustion each has an
independent expected refusal. A healthy next native child must work after the
exhausted one has physically exited. Do not replace these with a TS model or a
Host-computed sum.

Build native tools once in the package producer; the dedicated mandatory
installed Wasm campaign exercises the same archive/binary on Node 26 and 24
before the artifact proof. The native fixture, corpus, Cargo lock/toolchain and
new consumer enter both the full source subject and artifact conformance inputs.
The existing ESM, Electron, registry and nine native witnesses remain required.
Measure cold workflow time before changing a justified job budget; no optional
skip, reused old evidence or source exclusion qualifies the new path.

### Reviewed R4 resource and renewal handoff

Extend only the existing composed TEST Host and its actual GM/Effect/LMU ports.
Use two independent Host authority/LMU domains sharing one native permit budget.
The existing Effect semaphore admits a permit before a native file is opened;
release it on open failure or after observed physical close. A close failure
retains both the live file and permit. An unconditional `finally` release would
falsely reclaim live capacity. Borrowed sibling resources remain outside owned
capacity and survive another generation's retirement.

The following witnesses distinguish aggregate limits from per-attempt limits:

- At capacity three, two initial generations plus B preparation while A is held
  fill the owner budget. A second domain's update refuses before opening or
  evaluating. Actual A retirement frees one slot and a subsequent valid attempt
  succeeds. Record the measured peak and open/close identities.
- Hold a real preparation after native open and prove the candidate limit refuses
  another preparation. With retained-predecessor capacity two, hold A and B while
  C is current; D refuses before prepare until actual retirement frees capacity.
- Hold four actual invocations across old/current generations. The fifth refuses
  before its body; ending one invocation returns exactly one admission slot.
- Perform sixteen replacements using two actual signed artifacts and distinct
  generation/config identities. Every selected generation produces a useful
  result, every owned file closes once, original receipts stay unchanged and a
  borrowed sibling remains useful. This is sixteen replacements, not sixteen
  independently published versions or an unbounded leak guarantee.
- Exhaust finite retained attempt history and authority receipt capacity in
  separate cases. LMU `maxAttempts` bounds retained history, including failures;
  never delete records or reset a live runtime to turn it into a concurrency cap.
- Force cleanup failure before `FileHandle.close`; prove the same descriptor
  remains readable and its permit occupied. Original cleanup remains incomplete,
  admission cannot overbook, and active renewal refuses. The current Effect
  bridge has no qualified retry that can truthfully re-close an already closed
  scope. Emergency fixture teardown closes the same resource for test hygiene;
  it does not rewrite the failed result or count as recovery evidence.

For active quiescent renewal, seal admission, drain all work and physically close
all owned resources, preserving owner data and the selected enabled authority
head. Write the active checkpoint outside removed resource directories, then
observe the first process exit. A fresh process restores the same head and
publication receipts through the same Host bootstrap, defaults grants to false,
acquires a new resource for the selected generation and applies the protected
effect only under a fresh explicit grant. Replaying the original operation returns its
original receipt without publication. A new incarnation's attempt history is
permitted only after the prior process/resources are finished; authority receipt
history is preserved.

This profile qualifies orderly active renewal and fail-closed cleanup debt.
Arbitrary crashes with surviving native owners use LMU's separately qualified
PostgreSQL/cohort recovery profile, not a duplicate in-memory EF coordinator.
Per-memory and aggregate selected-workload capacity are not an overall hard RSS
limit. Keep disabled R1 restart and its handwritten history oracle intact.

### Reviewed R5 persistence and backup handoff

Use the actual official TUF reader with a minimal TEST Host persistence adapter
under the existing catalog qualification route. One exclusive writer owns the
cache/checkpoint; acquire an exclusive lock and read the latest Host record only
afterward. The record binds authority/bootstrap, accepted checkpoint, completed
cache inventory and operation stage. A temporary write, file sync and atomic
rename qualify process interruption at the tested boundary, not arbitrary power
loss. No new storage package, queue, KMS or service is required.

TUF persists metadata during refresh. Its cache may legitimately advance even
when the catalog is refused; the existing interrupted-publication test requires
that high-water retention. Do not roll the cache back on every error or move all
TUF writes into a clone committed only after successful catalog admission.
Checkpoint/cache agreement is a bound relationship, not equality of every
metadata version. Every trust check still uses `readCatalog`/`readCatalogBundle`
and the standard verifier, not handwritten signature checks.

Drive real child exit at physical persistence boundaries:

- Before cache modification, preserve the prior checkpoint and permit a normal
  read after the driver has observed the original child exit.
- After complete verified read and sealed candidate/cache inventory, but before
  accepted-checkpoint publication, a fresh process validates the exact sealed
  inventory and completes/reverifies without downgrade.
- After atomic publication but before reply, retry returns the same accepted
  checkpoint and does not create a second logical publication.
- During an unsealed upstream refresh, partial or corrupt cache refuses with
  recovery required. Partial first bootstrap, lost custody and unknown high-water
  state cannot auto-bootstrap or silently fall back.
- Concurrent writer gets a busy refusal; a later fresh operation succeeds after
  the owner exits. Stale-lock recovery requires the outer driver's observation
  of that exact child's exit and lock identity, not age or a guessed PID.

Backup a quiescent successful cache, targets and Host record with an exact
inventory. Keep an independent protected high-water record outside the backup.
Restore into a new protected directory, retain that high-water state and verify
through the official reader. A valid current backup resumes; an older backup
against newer high-water, foreign authority/bootstrap, missing or modified file,
or absent independent high-water refuses. Correct subsequent signed publication
can proceed only from proven recovered state. OD-002 remains open for production
key custody, unknown crash durability, clock, quorum, RPO/RTO and deployment.

### Reviewed R6 author and private release handoff

`packages/README.md` remains the single author route: contract-only project,
strict compilation, inert declarations, existing signed packaging/installation,
useful invocation and actual composed update. Document concrete actions for exact
revision, malformed payload, artifact identity and current-authority refusals;
optional omission is not execution failure. Add no SDK, generator, generic CLI
or parallel Host mechanism merely to demonstrate the route.

A separate executor follows the guide cold using the existing independent author
source and exact contract archive. Observe a real compiler diagnostic from one
wrong signature, fix it, sign/install/invoke, reject an incompatible update with
zero evaluation/effects, and complete A-to-B/cleanup. Retain the actual commands,
source/archive/lock identities, observations and corrections prompted by the
walkthrough. This is reproducibility evidence, not a human productivity study.
Finish the readiness record only after the affected R2–R5 campaigns also pass.

Private packages remain `0.0.0`: exact archive bytes and source-bound evidence
identify the qualified candidate. Contract revision, package version, executable
digest, installation and runtime generation are separate. The composed cohort
uses the exact GM/Effect versions and retained LMU provenance. Each breaking
change has a concrete migration and relevant old-reader/contract proof; no
implicit conversion, stable support window or automatic downgrade is inferred.
Support claims name only completed profiles and exact inputs. Public support/
deprecation windows remain OD-003 owner policy; public publication and product
adoption retain their existing separate gate.

### Plan review and execution controls

Three review passes preceded the remaining implementation: ownership/scope and
accepted-history consistency; independent catalog and native contract review;
and resource/persistence fault-boundary review against the actual reused APIs.
The refinements require full unselected-candidate capture, signed planner
provenance, real old-reader migration, pre-builder initializer refusal,
cleanup-held capacity, legitimate TUF high-water advancement and independent
backup high-water. No new project integration or shared mechanism owner results.

The recorded `feat/plugin-readiness-20261212` programme completed through
PR #91. Its R2/R3 parallelization and R4/R5 dependency sequence are historical
execution guidance. The subsequent native correction and PR #92 are recorded above.
Keep one coherent reviewed change; run focused strict/unit checks, then the
applicable installed end-to-end campaign, independent exact-head review, fresh
completed provider evidence, admission and all existing PR gates. Merge through
the existing owner route and verify main. A queued/running check is pending work,
not a passed gate or a reason to stop.

| Planning envelope, handwritten incremental LOC | Production/integration | Tests/fixtures | Focused engineer-days | Complexity / reliability / confidence |
| --- | ---: | ---: | ---: | --- |
| R1 exact revisions and installed GM/Effect/LMU contract composition | 80–250 | 650–1,300 | 3–6 | 5 / 8 / 8 |
| R2 signed candidate universe and joined planner | 250–550 | 500–1,000 | 3–6 | 6 / 8 / 7 |
| R3 one admitted finite executor profile | 250–650 | 600–1,200 | 4–8 | 7 / 8 / 6 |
| R4 selected aggregate and restart profile | 0 | 600–1,100 | 3–6 | 6 / 8 / 8 |
| R5 test Host checkpoint/custody recovery | 0 | 530–950 | 2–5 | 6 / 8 / 8 |
| R6 independent onboarding and release readiness | 0–100 | 150–350 | 1–3 | 3 / 8 / 7 |

These initial estimates exclude generated code, dependency locks, documentation,
native dependencies, CI queue time and real deployment. They are not code quotas,
measured availability or a delivery promise. R3–R5 alternatives overlap, so their
ranges must not be summed before the selected profiles are settled. The highest
R1 risk is actual interoperability of the independently released GM/Effect/LMU
cohort: check the installed public contracts and held-work lifecycle before
growing the fixture. Later estimates are refined after that first result.

Rollback is a reviewed source revert and renewed evidence for the resulting
artifacts; it does not erase Host state, reset trusted checkpoints or relabel
another source's receipts. Stable/public SPI admission, public release and real
product adoption retain their existing owner gates. Readiness preparation can
finish before those deployments, but their absent evidence remains explicit.

### Accepted plan coverage

**Coverage review, 2026-12-12:** the review inspected the delivered source
[`9c1626e0`](https://github.com/agent-teams-ai/extension-foundation/commit/9c1626e052cfd05422c1200badb8038cedfd1837),
the resulting main of PR #88. The review followed the complete A0–A6, E0–E6,
C0–C6 and P1–P6 cards, their accepted ADRs, current package sources and retained
qualification. No additional unimplemented EF mechanism was found within the
accepted private profile. This is a scoped inventory, not a claim that every
production profile or research proposal below is delivered.

| Plan items | Delivered implementation and useful evidence | Remaining boundary |
| --- | --- | --- |
| A0 / E0 / C0: scope and owners | ADR-0016/0017 admit exactly five private ordinary libraries; the [current system map](live-extension-system-map.md) separates EF, GM, LMU and Host responsibilities | A new package, public contract or stronger profile needs its own applicable admission; the owner/source inventory must be refreshed when that work is assigned |
| A1 / E1: authenticated package admission | [Evidence verifier](https://github.com/agent-teams-ai/extension-foundation/blob/566057324114690c8a66cc35eab2f258598445a6/architecture/checks/admission-evidence/index.ts), closed source inventory, real producer/collector and [five-package evidence policy](https://github.com/agent-teams-ai/extension-foundation/blob/566057324114690c8a66cc35eab2f258598445a6/architecture/package-evidence-policy.json); unavailable, changed or substituted evidence refuses | Every changed source/archive still needs genuine matching evidence; an earlier green run is not transferable to changed bytes |
| A2 / E2 / C1–C2 and the EF part of C6b | [Core public contract](../../packages/core/README.md#exact-point-and-operation-contracts) admits exact point, operation and payload-revision tuples; installed consumers exercise all four declarations, two owner payloads, complete preflight and explicit optional omission | Typed payload meaning and execution stay with the point owner; these declarations are not a published universal SPI |
| A3 / E3 and captured-content successor | [Node artifact adapter](../../packages/node-artifact/README.md) verifies the actual digest/signature/closure, evaluates captured bytes under current authority and exports detached content; signed installed consumers exercise useful effects and refusals | Trusted finite Node code only; Host receivers own effect authorization and the execution owner owns retirement |
| A4 / private E6 / C6a | [Packed author and Host qualification](../../tests/qualification/artifact/author-host.ts), separate contract/implementation archives, independently compiled author, strict public declarations, import/dependency closure and source-bound admission | Separate test Hosts do not establish independent public-SPI implementations or production adoption |
| A5: architecture and authoring route | [FMS profile](feature-module-standard-profile.md), package/source-boundary rejecting controls and the [current authoring route](../../packages/README.md#authoring-and-qualification-route) are maintained here | The original GM template follow-up belongs to GM; it is not an unimplemented EF mechanism |
| A6 / E4–E5 / C4–C5: joined invocation and lifetime | EF supplies verified bytes, exact contribution facts and the artifact lock. The [retained C6a lifecycle evidence](#current-private-implementation-and-qualification-2026-12-09) records the signed four-operation PostgreSQL journey, held A while B serves, disable/remove and restart with original receipts | This is the qualified LMU/Host reference profile. EF does not own another installer, grant store, coordinator or state-migration engine; real product adoption and broader recovery remain at those owners |
| C3 / planner part of P4 | [Ordinary artifact planner](../../packages/artifact-planner/README.md), exact WASM asset and [installed Node/Chromium harness](../../fixtures/pubgrub-wasm-spike/README.md); exact locks, incompatible graphs, permitted deltas and resource refusals | The fixture directory is the harness, not a second planner implementation. Product performance fit, new solving semantics and a broader version policy are not inferred |
| P1–P2: catalog selection and trust | [Portable catalog](../../packages/catalog/README.md) and [Node catalog](../../packages/node-catalog/README.md); exact/namespace/default authority, no fallback, signed connected/offline reads, rotation, strict expiry and checkpoint retention across orderly restart | Catalog service, publisher operations and production cache/clock/key custody remain outside this assignment |
| P3: registry transport | [Runtime qualification](../../.github/workflows/plugin-qualification.yml) exercises actual Distribution, GHCR and official Harbor, current-authority refusals and independently observed owned-resource cleanup | Only the named authentication/transport profiles are qualified; no registry service is implemented here |
| P5–P6 / selected stronger E6 experiments | Installed planner and portable core/catalog consumers in Chromium, actual Linux Electron, native Linux Extism/Wasmtime and distinct Worker termination controls | No browser TUF/OCI installer, additional native OS support or production hostile-code containment claim |
| F1–F4: follow-up correction and delivery | [PR #88 corrections](#qualified-correction-pr-88) and its resulting-main record below close URL parity, finite turn counting, installed portable browser behavior and author navigation | These completed corrections are not remaining LOC; a later changed archive has its own evidence requirement |

The [plugin-specific backlog](#plugin-specific-delivery-backlog) is an
obligation map: representative fixture, artifact, catalog and portable-use rows
map to the delivered rows above; installation, lifetime, state, SPI and adoption
rows retain their named owners and profile boundaries. It is not a second set
of all-or-nothing implementation tasks. The older
[qualification dossiers](../qualification/README.md) preserve their original
research snapshots. Their L0–L5 recommendations, W11 product/publication gates,
historical package-policy findings and old LOC envelopes do not reopen the
accepted private-package work.

The [PF research triage](#evidence-triage-and-conditional-implementation) is
mapped the same way: PF-01/02 use the admitted contract/package boundaries;
PF-03/06 use the exact planner and authored contribution witness; PF-04/05 use
current receiver authority and the named LMU/Host custody evidence. PF-07–11
reuse the selected author, UI, installed lifecycle, native and measured build
witnesses within their explicit profiles. PF-12–15 remain conditional on a
concrete extension point, unsupported valid graph or measured operating need.
The measured data concern concrete archive footprint, build and planner/runtime
behavior; no human authoring or time-to-first-plugin productivity benchmark is
claimed. Broader UI/scale performance, a stable SPI, production containment and
the 10,000–100,000-plugin capacity target retain their separate requirements.

The prior private-stage handoff below remains historical scope evidence. The
R1–R6 programme and current readiness record above describe the completed
functional preparation and its bounded diagnostic follow-up; actual product
adoption, catalog service and public admission remain separate:

| Later outcome | Owner and existing route | Evidence needed when that work is selected |
| --- | --- | --- |
| Real installation, enablement, grants and human confirmation | Product Host; [C6b handoff](#remaining-c6b-execution-2026-12-10) | Actual current authority and confirmation, durable original receipts, useful product lifecycle and recovery; test booleans cannot substitute |
| Stable/public SPI and publication | Point owner and EF; [OD-003 public decision register](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#public-spi-decision-register-refreshed-2026-12-09) | Applicable accepted successor, independent conforming implementations, compatibility/migration/release policy and real product evidence; the `0.x` npm releases of the five ordinary libraries under ADR-0020 are not this publication |
| Catalog service and operational trust | Catalog owner; [OD-002](../open-decisions/OD-002-catalog-security-and-offline-operational-parameters.md) | Canonical writer, publication and key/cache/clock custody with operational recovery; the selected strict expiry reader is already delivered |
| Additional execution, state and scale profiles | Existing Host, custody, GM and LMU owners; [C5 profile card](#c5-execution-card-state-recovery-and-profile-limits) | The particular browser installer, OS/isolation, durable observation, migration or scale discriminator; no generic new runtime or framework is authorized by an estimate |

The present reconciliation fixes current navigation and the Node catalog guide's
offline-file claim that was too broad. It changes no implementation or accepted
contract.
Verified cache reuse is part of the existing TUF refresh route; strict expiry,
returned-byte verification and no-network-fallback behavior remain intact.
Because the package README belongs to its archive and closed source subject,
this documentation correction received a fresh package campaign at
[`9129e881`](https://github.com/agent-teams-ai/extension-foundation/commit/9129e881782e3a921b7b354f5e21aeb74b5f47b9).
The [successful producer and collector](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48902706065)
bind all five actual records to push attempt 1 and
`sha256:f73efa0a719a735b236617a45d8dc23c15e8416dc60084aa5fccb03c7e6237c2`.
Only the Node catalog archive changed; the other four archive digests and all
conformance-source digests stayed identical. The metadata successor retains
that tested source instead of relabeling proof as its own commit.

The source campaign passed both Node catalog runs (14/14 on Node 24 and 26),
the actual planner archive in Node and Chromium (63 cases and 104 WASM calls),
the installed portable browser witness and both Rust boundary tests. The
[runtime campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48902706038)
passed all eight jobs, and [independent GHCR cleanup](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48903199390)
confirmed both attempt-owned packages absent. Source CI also found one new
directory link without a README; it now points to the actual policy file and
the complete local Foundation check passes. The source candidate's old admission
coordinates correctly refused changed inputs; those initial full-gate failures
are not counted as passes. [PR #89](https://github.com/agent-teams-ai/extension-foundation/pull/89)
owns the final exact-head admission, review, delivery and resulting-main record.

Production/test LOC for this reconciliation are both zero; historical
implementation estimates are not remaining work. Review covers factual status,
authority boundaries and the developer reading route; documentation checks and
ordinary required CI retain their existing owners.

### Delivered baseline

[PR #87](https://github.com/agent-teams-ai/extension-foundation/pull/87) was merged
as [`f8fc634e`](https://github.com/agent-teams-ai/extension-foundation/commit/f8fc634eb75f0620bb639f8c9b06db993040b48a).
The reviewed tree and resulting main tree match. Its
[post-merge verification record](https://github.com/agent-teams-ai/extension-foundation/pull/87#issuecomment-7636062391)
contains the actual source, package and runtime evidence: 24 successful checks,
no unfinished or unsuccessful checks, and one explicitly inapplicable push
admission job. Online package admission ran through the full topology gate.

| Accepted outcome | Delivered evidence | Boundary retained |
| --- | --- | --- |
| P1/P2: portable catalog and strict Node TUF | Five private packages admitted under ADR-0016/0017; signed online/offline, rotation, expiry and restart checks | Host protects cache/checkpoint/clock; no catalog service or operational key-custody policy |
| P3: registry transport | Installed consumer effects and refusal cases with real Distribution, GHCR and Harbor; owned-resource cleanup | Exact qualified authentication and transport profiles only |
| P4: artifact planning and author journey | Same planner archive/WASM in Node 24/26 and Chromium; signed independent author and joined catalog/planner/artifact Host | No public SPI publication or production Host adoption |
| P5: Desktop and browser-related evidence | Linux Electron installed-artifact journey; planner in real Chromium; earlier portable protocol fixture | Planner/browser-protocol success does not qualify a complete browser plugin installer or the portable catalog/contribution join |
| P6: bounded untrusted experiments | Native Linux Extism/Wasmtime and distinct JS Worker resource/termination cases | No production sandbox or untested OS/runtime claim |

The complete CI on that baseline passed architecture 113/113 on Linux and
macOS, 112 passed plus one explicit symlink-privilege skip on Windows, and
qualification 283/283. The symlink case actually executed on Linux and macOS.
These results qualify that source; they do not certify the changes below.

### Qualified correction, PR #88

**Delivered:** PR #88 merged as
[`9c1626e0`](https://github.com/agent-teams-ai/extension-foundation/commit/9c1626e052cfd05422c1200badb8038cedfd1837).
Its [resulting-main verification](https://github.com/agent-teams-ai/extension-foundation/pull/88#issuecomment-7639117131)
records 24 successful checks and one explicitly inapplicable standalone push
admission skip, with no pending or unsuccessful checks. The real online
admission ran inside the successful full topology gate. Package, Node/Chromium,
Desktop/native/registry and cleanup evidence was inspected on that exact main.
These are completed source-specific observations, not proof for later changes.

The follow-up audit corrected two defects, added the missing installed portable
browser witness and reconciled the current developer route. The executable
checkpoint is
[`fe67230b`](https://github.com/agent-teams-ai/extension-foundation/commit/fe67230b688deddc980e3308417d7f62b48a0ce7).
Its [five-package producer and authenticated collector](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48894640858)
bind source-input digest
`sha256:5ff84b3b5bda1142baae485aef1f268329ce77dbee165ca9363a3a648a8f7a89`.
Admission metadata retains that actual source and attempt; a metadata-only
successor does not relabel the proof.

| Accepted outcome | Observed result | Evidence and boundary |
| --- | --- | --- |
| F1: connected/offline catalog URL parity | Canonical and noncanonical URL spellings, including shared metadata/target endpoints, return the same verified facts. Offline import makes no network requests. Existing signature, expiry, rotation and rollback controls pass. | Actual signed catalog campaign on Node 26 and Node 24, 14/14 per runtime; source descriptors and trust ownership are unchanged |
| F1b: finite planner turn budget | The last permitted unsigned 32-bit turn is admitted; the next and subsequent attempts refuse. Ordinary finite counts are preserved. | Two native Rust boundary tests plus the installed Node 24/26 and Chromium WASM corpus |
| F2: installed portable browser behavior | The retained core/catalog archives produce one visible useful contribution. Five preparation refusals and current receiver revocation add no effects; the full optional omission and actual removal of all nine listeners are asserted. | Real Chromium, empty-cache offline installation, exact archive/graph checks, strict installed declarations and inert public-root imports; no browser TUF or OCI installer claim |
| F3: authoring and current navigation | Existing guides now give the clean package-build order, private archive installation and focused/native/browser/full gate routes. Accepted package choices, historical receipts and later owner work have separate current navigation. | Source-reviewed guides and complete Foundation checks; accepted ADR bytes remain unchanged |
| F4: reviewed delivery | Five genuine package proofs, final exact-head checks, the permitted owner merge, resulting-main verification and owned-resource cleanup completed. | PR #88's resulting-main record above; producer success alone does not replace those gates |

The URL correction normalizes only the offline transport prefix with the same
standard URL semantics as the official updater. It preserves logical authority,
bootstrap-root binding, cache recovery, strict expiry and filename admission.
The existing signed-source case first reproduced the old discrepancy, then
passed with shared and distinct metadata/target endpoints.

The solver now reports arithmetic exhaustion rather than saturating forever
at the accepted maximum budget. The boundary tests exercise the final allowed
turn directly; no multi-billion-turn run or lowered accepted input limit is
needed. The existing refusal category and normal observed counts are retained.

The portable consumer remains separate from the planner-only installation,
preserving that package's independent dependency closure. Only the full
Chromium route claims the additional browser observations; Node 24's explicit
`--node-only` route remains partial. Runtime code resolves the actual installed
public roots, and the bundle inventory rejects checkout implementation sources.
Portable catalog facts arrive after the selected trust boundary.

Clean hosted execution also exposed an incomplete omission expectation, a
fixture typecheck ordered before its package declarations, and missing explicit
development-only public dependency declarations. The exact expectation, build
order and existing fixture boundary were corrected. The fixture's new package
access is limited to the declared core/catalog public roots; private implementation
imports remain forbidden. Earlier failed or cancelled campaigns are retained as
diagnostics and are not counted as successful full qualification.

The integration owner controlled the plan, workspace lock, workflows, admission
records and delivery. The catalog and browser writers used separate source
areas, followed by independent review of the combined change and corrections.
All consumers and registries are disposable qualification environments.

| Original planning estimate, now superseded by the measured source checkpoint | Production/tooling LOC | Tests/fixtures LOC | Documentation LOC | Complexity / reliability / confidence |
| --- | ---: | ---: | ---: | --- |
| F1 URL parity correction | 1–15 | 30–90 | 10–30 | 2 / 8 / 9 |
| F1b finite turn-limit correction | 3–12 | 20–40 | 10–20 | 2 / 8 / 9 |
| F2 cold-browser useful behavior | 0 production | 250–400 | 30–70 | 4 / 8 / 8 |
| F3 current route and status reconciliation | 0 | 0 | 180–360 changed | 2 / 9 / 9 |

Those scores are original judgments out of ten. The 1–3 focused engineer-day
envelope was a planning estimate, not measured elapsed time. F3 documentation
exceeded its original range to correct existing navigation and add the
reproducible private-consumer instructions; that is completed work, not remaining
LOC. The accepted implementation adds no production package or dependency.

The measured Git delta from delivered baseline `f8fc634e` to executable source
`fe67230b` is 25 files, **830 added / 138 removed lines**, classified below.
Counts include comments and blank lines; they are not a complexity metric or
a target. Later admission coordinates and this evidence update are excluded.

| Observed source category | Added | Removed |
| --- | ---: | ---: |
| Production implementation, including comments | 5 | 2 |
| Focused Rust boundary tests | 25 | 0 |
| TypeScript qualification tests and fixtures | 327 | 24 |
| Workflow, dependency profile, development manifest and lock wiring | 24 | 7 |
| Existing documentation and developer navigation | 449 | 105 |

No accepted F1–F4 item remains open in PR #88. Preserve its exact source
campaign and resulting-main evidence rather than repeating it as a new task
or treating a queued successor check as a pass. Future source changes require
new producer evidence. Rollback remains a reviewed source revert with regenerated
evidence, not deletion of a user's catalog cache or reuse of another source's
receipt.

### Explicit later work

The [C6b handoff](#remaining-c6b-execution-2026-12-10) owns future real-product
installation, grants, human confirmation, stable public SPI and release work.
Catalog publication/custody policy remains in OD-002 and the catalog owner's
accepted contracts. GM composition, LMU replacement, fleet/state migration,
additional native OS targets and production hostile-code containment retain
their respective owners and profile gates. They are not implemented by this
assignment, and their absence does not turn the accepted private libraries
into an unfinished public release.

Use the [authoring and qualification route](../../packages/README.md#authoring-and-qualification-route)
for the next concrete developer action. The tables above distinguish delivered
mechanisms, this qualified correction and later owner work; do not sum historical
LOC envelopes below into a new remaining-code count.

## Authorized private package completion, 2026-12-11

The owner selected catalog option A and delegated the supported WASM planner
route. [ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
records exactly three additional private `0.0.0` ordinary libraries: portable
`@extension-foundation/catalog`, strict TUF `@extension-foundation/node-catalog`,
and `@extension-foundation/artifact-planner`. The selected planner route keeps
the official ordinary Foundation scaffold and verifies one exact local WASM
build/export delta. It does not add a generic scaffolder or an upstream release
dependency for this single asset profile. ADR-0016 remains the accepted owner of
the existing two packages.

**Delivered in PR #87; retained pre-merge source record.** The
prior TEST campaigns are retained below as historical evidence. Each new
identity now has its own cold installed consumer and authenticated producer proof.
Catalog connected/offline expiry remains strict; the Host owns cache, checkpoint
and clock. The combined disposable consumer verifies captured artifact bytes,
plans against their authenticated manifest and checks current authority before
the useful effect. Node 24/26 and the existing real Chromium resolver corpus
remain required. Catalog service, real products, GM/LMU implementation and
production operational policies are outside this increment.

Official Foundation 4.0.3 plans and apply receipts now materialize the three
libraries. The source implementation, five-package ownership profile, exact
dependency declarations and installed Foundation source-boundary check are in
place. Catalog and planner production mechanisms have one owner each; the old
TEST copies are removed. The resolver harness is a development-only pnpm
workspace with public `workspace:*` imports, not a sixth admitted library.
Its cold consumer still installs an actual archive through npm and verifies
the exact locked dependency bytes before execution.

The executable source at
[`10994449`](https://github.com/agent-teams-ai/extension-foundation/commit/109944493daccf6e414320e874abfb72cf41f482)
has completed the fresh qualification below. All five collected proofs bind
source-input digest
`sha256:e12a8345ff6d73b4b85ff901b5b9a336bd48db8407d480db1a2ac2fc14acae05`.
The admission successor changes proof coordinates and this plan only; the
authenticated admission check must still verify that its selected source bytes
match those proofs. A successful producer does not replace that check.

| Current evidence | Observed result |
| --- | --- |
| [Five-package producer and collector](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868735310) | All five archives built; independent installed consumers, closure/type/import checks and five authenticated proof records passed |
| [Planner producer](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868735310/job/150279109336) | Same packaged WASM on Node 26, Node 24 and real Chromium; 63 semantic cases and 104 actual WASM calls in each runtime; rejected policy and malformed inputs made zero WASM calls |
| [Push plugin campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868735222) and [PR plugin campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868739498) | Strict online/offline TUF catalog: 14/14; installed catalog-to-planner-to-artifact Host journey: two useful effects and zero effects in all five refusal cases; real Electron, nine native Extism cases and official Harbor profile passed |
| [GHCR attempt 1](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868735222/job/150279519886) and [independent cleanup](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868735222/job/150280265618) | Node 26 and Node 24 useful effects and credential/signature/current-authority refusals passed; exact attempt-owned packages and versions returned 404 after deletion |

The earlier metadata successor
[`b946f24b`](https://github.com/agent-teams-ai/extension-foundation/commit/b946f24b2717a592901cefb08a9e9b7fba08ce5b)
passed [authenticated admission](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48867588255/job/150275014356)
for all five previous records. The central Docs Protocol's ordinary frozen install
then identified an esbuild postinstall without an explicit policy. The workspace explicitly denies
only `esbuild@0.28.2` installation scripts: its reviewed optional platform binary
already supplies the exercised build API. Unknown installation scripts remain
errors under the default strict policy. The
[pnpm build policy](https://pnpm.io/settings/build#allowbuilds) and
[esbuild installation guidance](https://esbuild.github.io/getting-started/#additional-npm-flags)
describe this route. Dependency versions, integrity and build outputs are not
changed by this policy decision. The corrected source's
[ordinary frozen install](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48868739841/job/150280125417)
installed all 360 dependencies successfully with that policy. The remaining
wording diagnostic in that Docs job is corrected by this documentation successor.

The current result metadata binds the fresh producer proofs including that
workspace policy. Final delivery uses authenticated admission, complete CI and
the repository's existing review and merge rules; the current outcomes are
maintained in [PR #87](https://github.com/agent-teams-ai/extension-foundation/pull/87).
The source campaign's full CI rejected its older admission coordinates and
reported the wording diagnostic; those failures are not recorded as successful
complete CI. Current platform
and runtime evidence retains its explicit limits, including Linux-only native
Extism and Desktop profiles. Passing a previous fixture does not close any newly
introduced package gate.
The option comparisons and incremental P/T estimates below remain planning
context, not observed final LOC or elapsed delivery time.

## Purpose

**Execution scope clarified 2026-12-11.** This is the plugin-specific workstream for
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

Start with [current work and evidence](#current-plugin-work-and-evidence). The
[continued plugin foundation work](#plugin-foundation-continuation-2026-12-11) and the
[contract-first execution programme](#contract-first-execution-programme-2026-12-09).
These retain the detailed implementation cards. The
[current work and evidence](#current-plugin-work-and-evidence) selects today's
assignment and records which older delivery gates have completed. The
[December 10 C6b packet](#remaining-c6b-execution-2026-12-10) retains later product
and public admission work; those integrations are outside this assignment. The
[December 6 handoff](#current-work-and-agent-handoff-2026-12-06)
and [experimental-plugin continuation](#first-useful-experimental-plugin-2026-12-07)
retain the completed baseline and the fixture-first scope boundary.
The [implementation sequence](#implementation-sequence-2026-11-25) supplies
phase acceptance criteria, not a fresh assignment to repeat completed steps.
Dated work streams and qualification successors retain their historical evidence.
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

The delivered main baseline includes five private provisional packages:
the original pair selected by
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
and the three additional identities under ADR-0017. PR #87 completed their
source-bound admission and resulting-main verification. Changed source inputs
still require fresh evidence through that same gate. The
[earlier execution status](#workstream-a-execution-2026-11-26) retains its original
package and tooling scope. There is no released
public extension SPI or complete production plugin Host. The November 23
70–75% rubric concerns bounded live-update planning, not plugin completion.

## Plugin foundation continuation, 2026-12-11

**Owner instruction executed by PR #87:** complete the remaining plugin work end-to-end,
research and detail the plans where necessary, without integrating into real
products. The owner explicitly continued after the broader completion audit;
the narrow PR #86 completion below was not the completion of that broader
assignment. Its delivered outcomes and the new correction are recorded in the
current work table above. Get Modular and Live Module Updates implementation remains with
their other agents. Do not change their repositories or real consuming products.

The starting main is
[`8ba4ee3b`](https://github.com/agent-teams-ai/extension-foundation/commit/8ba4ee3bbb5eb4cea2f125201f74df96fd7d5ef9),
including merged [#86](https://github.com/agent-teams-ai/extension-foundation/pull/86).
The exact private Node author journey is complete on that baseline. Its
[resulting-main package campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48813989639)
and [complete CI](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48813989921)
retain the actual execution evidence. Those successes do not establish native
artifact execution on Windows/macOS, Browser/Desktop execution, catalog trust,
hostile-code containment or a supported resolver release.

### Remaining coherent increments

This is the original PR #87 breakdown. Its package and protected-delivery
gates completed on the recorded resulting main; the subsequent F1–F4 correction
also completed through PR #88. Use the current readiness record above for the
active follow-up. Profile limitations remain effective.

One integration owner controls this plan, OD-002/OD-003, root dependencies,
workflows, package admission and final delivery. Parallel writers own only
their named feature/qualification files. Keep implementation, qualification,
package admission and stable publication separate in every result.

| Increment | Existing owner and allowed surface | Concrete next result and gate |
| --- | --- | --- |
| P1: authority selection | EF, ADR-0004 and ADR-0017 portable catalog package | Exact/longest-namespace/explicit-default routing, no fallback and source-bound admission passed the delivered installed-package campaign |
| P2: signed catalog trust | EF, ADR-0017 strict TUF package | Connected and strict-expiry offline readers, signed rotation, restart/rollback, interrupted publication and the installed catalog-to-planner-to-OCI join passed the current archive campaign; no production custody or expiry default is inferred |
| P3: registry transport | Existing node-artifact and artifact qualification | Actual authenticated Distribution, private GHCR and official Harbor 2.15.5 passed useful installed-consumer and rejecting cases with owned-resource cleanup; exact profiles are recorded below |
| P4: author/resolver delivery | EF, ADR-0017 ordinary package and exact WASM delta | The supported package, pinned build/asset route and source-bound admission passed Node 24/26 and Chromium archive qualification |
| P5: Browser/Desktop | EF artifact/contract adapters; existing execution owners | Actual sandboxed Linux Electron 45.5.0 renderer/preload/main passed the installed public-package journey and physical process exit; preserve unrelated target guards and admission boundaries |
| P6: untrusted profile | Existing execution mechanism, EF admission adapter | Native Extism 1.42.0 / Wasmtime 50.0.4 passed nine bounded resource/effect controls; JS Worker timeout/exit also passed its distinct experimental profile; neither admits a production sandbox |

The catalog service's PostgreSQL store, moderation and publication backend
remain with the catalog owner under ADR-0003. GM composition, LMU replacement,
product grants/state/confirmation and real product adoption are not moved into
EF. Stable public SPI and npm publication retain their accepted gates; this
assignment does not claim a real product slice where the owner excludes one.

### Executed candidate checkpoint, 2026-12-11

The executable candidate at
[`7b00f34b`](https://github.com/agent-teams-ai/extension-foundation/commit/7b00f34bc945dd1d712ef05ce0d269f96e4d6478)
has completed the following actual jobs. These are source-specific TEST and
existing-package observations. Protected PR delivery, package admission and
any new supported package/profile remain separate completion conditions.

| Evidence | Observed result |
| --- | --- |
| [Shared checks](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173117189) | Strict tooling/qualification type checks; six selector tests and four real finite-command tests on Node 26; all 24 catalog, JS Extism and finite-command cases on Node 24 passed |
| [Package campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900277/job/150173116753) | Cold-installed core and artifact packages; same artifact archive on Node 26 and Node 24; authenticated HTTPS, catalog-to-OCI join, useful effects and refusing controls passed |
| [GHCR](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173580792) | Real private publication and installed use on Node 26 and Node 24; wrong/missing credentials and wrong signature refused; own package deletion and package/version 404 readback passed |
| [Harbor](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173580802) | Exact official 2.15.5 release and signature; private project, publisher and read-only robot; useful call, wrong CA/credentials/signature and reader-push refusal; API absence and physical owned-resource cleanup passed |
| [Native Extism](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173581158) | Nine of nine mandatory Linux x64 tests passed, with no ignored or filtered cases; exact locked source and limits are in the [native profile](../../fixtures/extism-native-profile/README.md) |
| [Desktop](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173580807) | Electron 45.5.0 / embedded Node 24.22.3; sandboxed isolated renderer, actual button/preload/main path, one evaluation/effect, four refused cases, physical main/renderer exits and empty staging passed |

All registry and Desktop consumers above installed node-artifact archive
`sha256:4731b6cdff8c33b2d133c9ffdb1b1f25d2ecb690a7daf11eecbc90416cb4e537`.
The [authenticated collector](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900277/job/150175508127)
binds the two existing packages to source-input digest
`sha256:1ccc7b5d8bdae14ed7ed414b6d31f7a7e260c94e70911dab931c6d7d01b07fec`.
Admission metadata must use those actual records; they do not certify another
executable source or any proposed additional package.

The [old GHCR cleanup](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900393/job/150173117455)
also completed: its exact private package was soft-deleted with package and
contained-version 404 readback. Harbor removed its own containers, networks,
volumes, files and twelve loaded images while preserving six preexisting images.
These are observed API absence and owned-resource cleanup, not claims of a
registry's irreversible physical data purge.

The Windows selector passed all six tests after directory identity replaced
pathname-spelling comparison. Its earlier aggregate failure at this checkpoint
was the expected stale package-evidence binding; refreshing evidence must still
pass the normal complete Windows and repository gates. A partial job is not a
successful aggregate. Linux native/Desktop observations do not establish
Windows/macOS artifact execution, Browser installation or hostile-code safety.
Deployment custody, stable SPI, new package admission and real product adoption
remain outside these observed TEST results.

### Implementation sequence and decision boundaries

1. Reconcile accepted contracts, current source and exact existing evidence.
   Correct the earlier scope interpretation without relabeling its historical
   results. Research only choices that change the next bounded implementation.
2. Complete independently authorized qualification and existing-profile fixes,
   beginning with HTTPS/auth and deterministic catalog authority cases.
   Use real native tools and installed archives, not replacement mocks.
3. Prepare executable candidates and concrete scoped successors for new package,
   trust and execution profiles. Keep them provisional while the applicable
   owner-level choice is open. A proposed ADR or passing fixture is not approval.
4. After the applicable decision, materialize only the admitted cohesive
   surfaces, preserve public dependency closure and rerun source-bound evidence.
   Do not weaken package topology, immutable ADR checks or required protections.
5. Review the complete resulting diff, fix all in-scope findings, run required
   gates, deliver through the normal protected PR route and verify resulting
   main. A queued/skipped check or another profile's pass does not close a row.

For ordinary contract/catalog qualification, reuse strict
`pnpm qualification:typecheck` and the existing qualification runner. Transport
changes use `pnpm qualification:artifact-packed:check` and the retained-archive
Node 24 route. Any new native/browser claim needs its actual execution in the
owning campaign. Final delivery uses `pnpm check:changed`, `pnpm check:fast`,
the complete CI/Docs Protocol gates and authenticated package admission against
the current source inputs. Keep credentials outside source, logs and archives.

### Catalog candidate and admission handoff

The [OD-002 candidate record](../open-decisions/OD-002-catalog-security-and-offline-operational-parameters.md#executable-strict-expiry-candidate-2026-12-11)
owns exact mechanism, state/clock limitations and offline semantics. The
[OD-003 package packet](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#private-catalog-admission-proposal-2026-12-11)
compares separate catalog/Node catalog packages, core reuse and continued
TEST-only delivery. The recommended strict connected/offline profile needs no
catalog service, grant store, new supervisor or Foundation recipe.

Ordinary routing, verification adapter fixes and E2E qualification are already
authorized by this assignment. The owner selected the two-package catalog
option; ADR-0017 records its exact private package/profile scope and the selected
ordinary-scaffold WASM route. These choices are resolved for this increment.
Future deployment key custody, quorum, TTL/grace and recovery policy remain with
the catalog operator; choosing every deployment parameter is not a prerequisite
for the bounded verifier. Preserve the distinction between source implemented,
observed execution, package admission and stable publication.

### Remaining cost and evidence ledger

The audit counted 981 nonblank implementation lines in the two admitted packages
and 556 existing implementation lines in the PubGrub candidate. Moving those
lines is not new implementation. The following table preserves the initial
pre-implementation planning envelopes; it is not a current remaining-code count.
These are estimates of new/changed handwritten code, not quotas, net growth or
measured readiness percentages.

| Bounded increment | Production/tooling LOC | Qualification LOC | Documentation LOC | Confidence |
| --- | ---: | ---: | ---: | ---: |
| Authority routing | 150–300 | 250–450 | 100–180 | 5/10 |
| Selected existing trust mechanism adapter | 400–800 | 700–1,400 | 220–350 | 3/10 |
| Registry transport/interoperability | 0–150 | 300–650 | 100–180 | 4/10 |
| Neutral author/release preparation | 0–150 | 150–350 | 180–300 | 5/10 |
| Optional supported resolver promotion | 80–200, plus existing code moved | 150–350 | 100–200 | 5/10 |
| Browser/Desktop/untrusted adapters combined | 400–950 | 1,200–2,450 | 350–630 | 2–3/10 |

At that audit baseline, the first five rows implied approximately 6–15 focused
engineer-days with ready prerequisites; this is not the current remaining-time
estimate or a delivery promise. Expected reliability for each
declared bounded mechanism is 7–8/10; complexity is 3–4/10 for routing/transport,
5–6/10 for packaging/trust and 6–8/10 for execution-profile integration.
These are judgments, not observed availability. Runtime/sandbox implementation,
catalog backend, deployment, owner decisions and real project adoption are not
priced into adapter LOC. Native OS work can overlap Desktop work; do not add
overlapping ranges into an exact whole-program total.

**Historical catalog estimate before option A implementation:** at source
`7b00f34b`, the eight catalog files contain 886 physical source lines (832
nonblank), including contracts, adapters, real signed fixtures and assertions.
They are implemented candidate lines, not code still to write.
Before the owner selected option A in OD-003, the estimated additional work was:

| Remaining catalog delivery | Production/admission/tooling LOC | Package/consumer qualification LOC | Documentation LOC | Engineer-days |
| --- | ---: | ---: | ---: | ---: |
| Strict portable catalog plus Node catalog admission | 150–350 | 250–500 | 80–140 | 3–6 |

This historical estimate started after the implemented candidate and decision packet;
simple source relocation and generated scaffolds/locks are excluded. Reuse the
existing signed specimens and installed artifact join. The estimate includes
public-root packaging, exact source/evidence binding and independently installed
Node consumers; it excludes catalog backend/custody operations, GM/LMU and real
products. Confidence was medium. This estimate superseded the original
routing/trust budgets; it was not additive. The current five-package checkpoint
at the top of this document supersedes it as the execution status. Final delivery
completed matching admission and all required PR gates in #87. An unknown test failure is a risk to
diagnose, not a reason to budget redundant experiments.

At the same source, the native Rust fixture has 358 physical lines, the six
Desktop files 480, the JS Extism fixtures 248, and selection implementation/tests
506. The seventeen transport/shared-command files contain 1,589 physical lines,
including existing files changed by this continuation. Counts include blank
lines, exclude generated locks and documentation, and are not net additions or
a measure of completion. Supported catalog and planner package work retains
its separately priced admission increments; source moves are not counted as
new code. Other execution targets and a production runtime profile are not
automatically admitted or assigned a zero remaining cost by these observations.

The catalog admission falsifier required a clean installed public package
that retains accepted metadata/checkpoint across restart and refuses an older
signed catalog before artifact delegation. The current archive campaign passed
that specimen, and the package-local WASM recipe passed its distinct installed
Node/Chromium corpus. Their final authenticated records and protected delivery
completed in #87; changed source must qualify again through the same gates without
repeating unrelated spikes.
Record executed commands/source/artifact identities as each increment finishes.
Rollback is a reviewed source revert with regenerated evidence; historical
receipts are never edited to certify changed executable inputs.

## Plugin-only E2E completion, 2026-12-11

**Historical PR #86 increment:** the initial execution interpreted the owner's
plugin assignment as EF's existing private packaged profile and its independent
disposable author/Host journey. The owner subsequently clarified that the broader
remaining plugin foundation must also be completed; the current continuation
above corrects that overly narrow interpretation. This completed increment did not change
Get Modular, LMU, Orchestrator, Runtime, Platform or the frontend. Their existing
contracts and qualified evidence are dependencies, not additional work here.
The broader December 10 packet below remains a future owner route, not an
instruction to start a real product Host in order to finish this increment.

### Audited remaining seam

The inspected baseline is
[`c2594f52`](https://github.com/agent-teams-ai/extension-foundation/commit/c2594f521721ae5b8d0fde738e977bbb363ea9b6),
including merged [#85](https://github.com/agent-teams-ai/extension-foundation/pull/85).
The ordinary core already provides exact point/operation/payload-contract
matching and complete structural/tuple preflight. The
[earlier TEST adapter](https://github.com/agent-teams-ai/extension-foundation/blob/c2594f521721ae5b8d0fde738e977bbb363ea9b6/tests/qualification/candidate-envelope-v2.ts)
still uses separate operation and contract lists and matches each payload
individually. The
[signed author journey](https://github.com/agent-teams-ai/extension-foundation/blob/c2594f521721ae5b8d0fde738e977bbb363ea9b6/tests/qualification/artifact/author-host.ts)
installs that adapter, so its successful run does not exercise the new complete
tuple boundary. This is a specific integration gap inside qualification, not
missing product authority or a reason to add another plugin manager.

Keep the TEST adapter as a bounded JSON decoder followed by the installed
`matchPointContributions` API. The core owns inert snapshots, exact bindings,
whole-candidate rejection and payload validation. The disposable Host retains
its useful review/quota semantics and separate receiver authority. The generated
draft JSON Schema remains independently qualified author guidance; it is not a
second runtime admission authority. Its Unicode character bounds and the core's
UTF-16 budgets retain their documented distinct measurements.

### Coherent implementation and acceptance

| Step and owner | Changed surface | Required observation |
| --- | --- | --- |
| EF qualification: consume the shipped tuple API | Existing candidate adapter and its focused tests | All four declarations use explicit operation/contract bindings; malformed carriers and incompatible tuples, required or optional, refuse the complete batch before owner predicates; no selected prefix escapes |
| EF qualification: signed independent author | Existing `artifact/author-host.ts` and packaged review Host | Real signed incompatible tuple refuses with zero owner predicates, executable evaluations and protected writes; compatible metadata for an unsupported execution operation still refuses before evaluation; useful valid review/quota behavior and explicit optional omissions still work |
| EF delivery: verify the same supplied archives | Existing package-conformance workflow and native commands | Separate contract, author and admission archives; producer sources removed; installed strict declarations; actual ORAS/Cosign/Distribution execution on Node 26 and the retained artifacts on Node 24 |
| EF delivery: refresh authenticated admission | Existing package admissions and evidence policy | Successful push collector supplies exact source, artifact and conformance coordinates; current PR verifier accepts that unchanged qualification closure; complete checks and reviewed delivery follow |

Reuse the current native campaign, not a new framework or a mock registry.
It selects Linux x64, Node 26.12.1 and 24.22.3, pnpm 11.20.0, TypeScript 7.0.2,
ORAS 1.4.0, Cosign 3.1.6 and Distribution 3.1.2 on disposable loopback storage.
The core and Node artifact production APIs remain unchanged. The private TEST
adapter's previous signature, failure mapping and independent operation list
are replaced together at their callers; no compatibility shim is needed for an
unpublished fixture. No persisted product state needs migration.

Focused commands are `pnpm qualification:typecheck` and the two existing
candidate-envelope test files after the core build. Then use
`pnpm qualification:core-packed:check` and
`pnpm qualification:artifact-packed:check` with the verified native tools.
Retain the producer output and run the existing Node 24 consumer route against
those archives. Repository delivery still requires `pnpm check:changed`,
`pnpm check:fast`, complete CI, Docs Protocol, package conformance/admission and
source identity. A local pass cannot replace the authenticated push collector.
Do not hand-construct its receipts or use an older source's passing result.

The highest-risk unknown is whether the signed Host accidentally still follows
its old semantic path. Falsify that with a signed candidate whose point supports
both operations but whose payload contract is only declared under the other
operation, placed after a valid contribution. Observe the exact refusal and
zero payload predicates/evaluations/effects. Keep existing signature, digest,
target, required/optional, authority and cleanup controls in the same campaign.

**Incremental estimate:** P = 0 production LOC; T = 120–260 changed qualification
LOC, with duplicated matcher code removed; documentation = 80–130 lines.
Allow 1–2 focused engineer-days including review and delivery, assuming the
existing CI and native releases remain available. Complexity 3/10, expected
reliability within this private profile 8/10, confidence in fitness 9/10 and
estimate confidence 8/10. These are planning judgments, not a test-count or
code-size target. One EF PR owns the adapter, rejecting cases, plan and refreshed
evidence; its integration owner controls shared admission records. Rollback is a
reviewed source revert with refreshed evidence, not reuse of stale receipts.

### Completion boundary and later work

**Qualified implementation:** [PR #86](https://github.com/agent-teams-ai/extension-foundation/pull/86)
uses producer source `2e2fdc4419bccf99754d86af0b80d2fd3d59fff3`. The authenticated
[push campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48800066785)
passed both the actual package job and its separate evidence collector.
The final local signed runs also passed on Node 26.12.1 and Node 24.22.3:
21 artifact/transport rejecting controls, 20 author preflight refusals and
three receiver refusals per runtime, alongside useful review/quota behavior.
The incompatible tuple caused zero owner predicates, evaluations and effects;
the compatible unsupported execution profile refused before evaluation.
The four retained artifact/contract/admission/author archives were byte-identical
across runtimes, and the core digest also matched. The independent review's
missing executable-profile control was added and its final review was clean.
This is technical review, not a GitHub approval. PR #86 retains exact delivery
checks and resulting-main observations; the producer proof alone does not
represent those later results. Historical LMU receipts keep their original
source/archive identities and are not relabeled by this EF qualification.

Close this plugin-only increment when the actual authored archive passes the
signed installed route on both selected Node runtimes, all affected source and
repository gates pass, and the reviewed result is delivered and verified on
main. Preserve exact run/source links in the delivery record. C1–C6a are already
closed for their declared profiles; do not repeat their LMU implementation.

Real product installation/current authority/human confirmation, stable public
SPI and npm publication remain separate admission milestones under ADR-0016
and the applicable successors. Browser/Desktop execution, hostile-code
containment, broader registries and fleet/state-migration profiles retain their
own plans and qualified evidence requirements. They are not implied by this
Linux private author journey; the current continuation above now assigns their
remaining EF work and decision preparation. No new owner-level
architecture choice is needed to reuse the already shipped matcher.

## Remaining C6b execution, 2026-12-10

**Historical continuation packet:** the December 11 owner scope above selects
the current EF-only work. The product and public rows below remain explicitly
outside that assignment; their accepted contracts are preserved.

The December 10 packet selected C6b preparation and implementation after C6a
as its then-current continuation. The [current EF-only assignment](#current-plugin-work-and-evidence)
excludes real-product and public-release implementation; the earlier private
evidence does not become public or product evidence.
Keep one plan and its actual owning increments. The dated C6a sections below
retain their implementation rationale and source-bound results.

**Verified baseline:** [EF #84](https://github.com/agent-teams-ai/extension-foundation/pull/84)
is merged as `ed8f4fd1f611a1515fa6481c66c8e146505c9b14`. Its resulting-main
[CI](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48443491299),
[Docs Protocol](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48443491654)
and [package campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48443491376)
passed. LMU #56 and its resulting-main proof below are complete. LMU main
`0178dc4033280efae6db48b1eeecf3d16749f8ec` subsequently passed its
[132-case native campaign](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48446441662),
including the signed four-operation/exact-lock lifecycle. Do not rerun or
reimplement this baseline merely to relabel it C6b.

### Concrete continuation and ownership

| Increment | Implementation owner and files | Acceptance before completion |
| --- | --- | --- |
| Exact point/operation metadata | EF [#85](https://github.com/agent-teams-ai/extension-foundation/pull/85), existing `packages/core/src/features/contributions` and installed core consumer | Explicit point revision + operation + payload-contract revision; whole-batch preflight; retained v1 behavior; all four operation declarations and negative vectors in an installed strict consumer; current package admission and owning CI |
| Narrow useful operation | Orchestrator [#174](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/174), Agent Context `sandbox-manifest/application` | Canonical manifest reader, immutable six-field projection, exact byte bounds, original cancellation and current `context.read` at both disclosures; protected provider diagnostics cannot escape |
| Independent author evidence | Orchestrator #174, `tests/qualification/manifest-summary-authors` | Two independently written formatters use one separately packed pure contract; producer directories removed before fresh consumer installation; alias-free strict declarations, actual runtime, exact archive/source hashes and rejecting cases |
| Actual product Host integration | Orchestrator OD-043 and ADR-0121 owners | Qualified Target/current authority and action-bound human confirmation; one authoritative Host with durable original receipts, actual exclusion/fencing, EF/GM/LMU join and useful lifecycle/recovery witnesses |
| Stable/public admission | Product point owner and applicable EF ADR successor | One real product slice and two independent conforming implementations; explicit compatibility/migration/release policy, authenticated artifact evidence and resulting-main/publication verification |

The neutral matcher closes a demonstrated gap: separate operation and payload
lists allow an unintended Cartesian product. The ordinary library now admits
only explicit tuples and reuses its existing inert snapshot and budgets. It
does not create a new registry, resolver, permission store or invocation engine.
See its [author guide](../../packages/core/README.md#exact-point-and-operation-contracts).

The product candidate uses the already accepted
[ADR-0121](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/2526abd0080782a2ff9627cfbf0624ee7396af76/docs/decisions/0121-first-server-manifest-summary-profile.md):
six read-only fields, 4,096 input bytes, 2,048 output bytes, one active Linux x64
Host, and human action-bound activation. These three policy choices do not need
another vote. The author port contains only the reduced input, original
`AbortSignal` and `Promise<string>` result; there is no universal plugin context.
The author packages stay private `0.0.0` candidates while product admission and
the public compatibility policy are unresolved.

### Product integration facts that must be materialized

The independently authored formatters and the application candidate prepare
useful semantics. Their conformance runs do not establish a running product
authority or production Control Host. Continue through the actual owners:

1. Bind the captured principal, resource, project, tenant and authenticated
   Target to the current authority adapter. Identity account/session status
   alone cannot establish `context.read`. Do not reinterpret an account-status
   lease as a resource-grant or action-confirmation lifetime.
2. Materialize the accepted human-confirmation policy for the exact action,
   executable candidate, Target and scope. Define the issuing/verifying owner,
   one-use/replay behavior and qualified freshness/clock bounds. A test boolean
   or an automated activation cannot stand in for this observation.
3. Join the existing verified-artifact and invocation/update mechanisms at the
   selected Host. Preserve one canonical publication owner and original receipt;
   new PostgreSQL persistence follows the accepted MikroORM ownership. Reuse
   the existing LMU facade and GM composition/resource mechanisms.
4. Run install A → invoke → reject incompatible B → hold admitted A while useful
   B serves → disable/remove → restart/reconcile, including lost acknowledgement,
   current authority revocation and old owner exclusion. Reopen admission only
   from agreeing authoritative receipt/head/owner readback.
5. Record the exact independently authored implementations and real product
   evidence in the applicable admission successor before stable publication.
   A second test Host or a second formatting style is not itself a second
   production integration required by a broader product distribution gate.

Orchestrator [Draft #172](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/172)
retains a proposed bounded admission packet. It is not silently accepted or
superseded by #174. Resolve its concrete owning contract fields against actual
implementations; do not ask for the URL of a service that does not yet exist.
The selected product authority and confirmation evidence must be real before
exposure, while contract, code, documentation and conformance work can proceed.

### Increment estimates and review record

These are estimates for remaining code, not a promise that every broader profile
is part of this continuation. Count shared implementation once; tests and docs
are separate. Do not add wrappers merely to reach an estimate.

| Increment | Production/candidate LOC | Qualification/docs LOC | Complexity / reliability / confidence, 1–10 |
| --- | ---: | ---: | --- |
| Explicit point tuple admission | 200–280 | 250–450 | 4 / 8 / 9 |
| Narrow receiver plus two author implementations | 200–330 | 600–1,000 | 5 / 8 / 8 |
| Actual authority, confirmation and Host join | Re-estimate after the owning provider/receipt contracts are concrete | Reuse existing lifecycle campaigns; add actual product witnesses | 8 / 7 / 5 |
| Stable compatibility/release admission | Small contract/policy changes if the real slice validates the candidate | Exact artifact and product evidence; no duplicate campaign | 6 / 8 / 6 |

Independent review of this increment found and corrected two substantive
receiver problems: provider exceptions could disclose protected input after
revocation, and large strings could allocate before the byte check. The receiver
now returns fixed safe errors and checks cheap string bounds before exact UTF-8
encoding. Original caller-owned cancellation retains its own reason. Tests
exercise both corrections. The independent core review also corrected test
imports to declared feature entrypoints and retained JSON vectors in their
already governed qualification boundary.

The earlier [ten improvement passes](#ten-improvement-passes-and-final-agent-handoff)
remain the review history. This continuation adds source and executed evidence
to that plan; it does not claim ten new independent approvals. Each PR records
its current runtime, strict compiler, installed-package and owning CI results.
Merge a bounded increment after its applicable checks pass, then verify main;
keep remaining product/public milestones explicit until their own exits pass.

## Contract-first execution programme, 2026-12-09

**Historical execution programme:** use the current
[accepted-plan coverage](#accepted-plan-coverage) for delivery status and the
next owner. EF #84 and LMU #56 are merged; instructions below to deliver those
changes describe the original checkpoint. Their contracts, exact receipts and
limitations remain useful, but they are not outstanding PR assignments.

**Owner:** one integration owner for Extension Foundation, Plugin System and the
cross-owner seams. Work is coordinated as one programme; implementation may
advance in parallel only after the shared contracts and file ownership are
explicit. Prefer a few substantial, reviewable PRs over a PR per small phase.
Do not create a second backlog: this section is the execution order for the
existing E0-E6 and the OD-003 decisions below.

### How an executing agent uses this plan

Read this programme first, then only the linked owner contract and source needed
for the selected increment. The
[operation/dependency design](extension-operations-and-dependency-resolution.md)
owns detailed proposed semantics;
[OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#public-spi-decision-register-refreshed-2026-12-09)
owns unresolved public-contract decisions. This plan owns work order, acceptance
and handoff. Older dated sections below are retained evidence and context, not
instructions to restart completed work or another current backlog.

Use the current owner `AGENTS.md`, accepted ADRs and package adoption before
editing. Refresh only sources relevant to the changed boundary and their open
PRs; C0 does not require re-auditing the whole organization before each commit.
Record the exact tested revision in the owning PR. A moved default branch is
navigation to newer code, not permission to reuse a previous result for it.

**C6a completion state:** the selected C6a private contract and runtime
evidence matrix is closed. The useful installed headless journey includes all
four operations and the same admitted artifact/lock through the original
PostgreSQL lifecycle. EF #84 delivery and resulting-main verification are now
complete as recorded above; they are not another C1-C6a implementation.
A real product plugin, stable public SPI, marketplace, new runtime and fleet
rollout are separate milestones. Public publication still follows ADR-0011/0015.

| Work | Qualified or retained result | Continuing boundary |
| --- | --- | --- |
| E0-E3 and provisional package evidence | EF #70/#75/#79/#80 merged; existing core and verified-artifact packages, independent Configure + Add author and signed installed journey | Reuse their exact admitted profile; change only a demonstrated missing primitive |
| C1/C2 candidate metadata and authoring | EF #82 vectors retained; [EF #84](https://github.com/agent-teams-ai/extension-foundation/pull/84) supplies two owner payload semantics, separate private contract/admission packages, generated schema validation and an independently compiled author; complete EF CI and actual Node 26/24 package qualification passed at `c7add1a6` | Preserve the exact qualified private archives; these TEST packages do not publish a stable SPI |
| Decorate / Replace runtime | [LMU #54](https://github.com/agent-teams-ai/live-module-updates/pull/54) merged as `b1f35277f0806a5f2bc9e16161612f6e981b35aa`; [resulting-main native campaign](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48335016564) passed 132 tests with no skips; the new signed binding passed at `9bc0ea48` | Reuse the eight private lifetime cases and actual FD/DOM observations; no public implementation is implied |
| Observe runtime | One shared bounded policy, 11 composed cases, real PostgreSQL reconstruction and the actual authored callback Promise qualified in [LMU #56](https://github.com/agent-teams-ai/live-module-updates/pull/56); final native run passed at `9bc0ea48` | Transient delivery only; no durable replay or hostile-code isolation claim |
| C3 artifact planning | Actual PubGrub 0.4.0/Rust 1.92.0 WASM; the same installed archive passed 61 handwritten cases and 104 engine calls in each of Node and Chromium, with native Worker controls; complete EF CI passed at `c7add1a6` | That exact resolver archive also passed the joined lifecycle; synthetic cases alone do not establish signed catalog binding or product performance fit |
| C4-C5 integration | Actual signed four-operation catalog binding, exact canonical receipt and continuous PostgreSQL lifecycle passed at `9bc0ea48`; original acquisitions, management receipts, sibling work and user data were preserved | Direct Linux x64 Node/PostgreSQL private profile; separate existing cohort/crash guarantees retain their own custody limits |
| C6 delivery | Selected C6a evidence rows and resulting-main delivery are closed; EF #84 and LMU #56 are merged with qualified source evidence | Continue the explicitly selected C6b work above; do not repeat C6a or infer stable/public admission |

Earlier EF #82 and LMU #54 checkpoints remain historical evidence. LMU #56 is
merged; EF #84 delivery is complete. No earlier
pass qualifies changed executable inputs, arbitrary browser/Desktop placement,
untrusted execution or a production Host.

### Current private implementation and qualification, 2026-12-09

This checkpoint records completed EF qualification and the successful continuous
PostgreSQL lifecycle proof. The selected C6a private evidence matrix is closed;
its source/artifact limits remain explicit. Deliver the owning
[EF #84](https://github.com/agent-teams-ai/extension-foundation/pull/84) increment
and verify resulting main; do not reimplement the completed phases.
[LMU #56](https://github.com/agent-teams-ai/live-module-updates/pull/56) merged as
[`5c597441756e1530f321e1d4e9f85d2967133abb`](https://github.com/agent-teams-ai/live-module-updates/commit/5c597441756e1530f321e1d4e9f85d2967133abb),
preserving the qualified source tree `c61396a100ed6065a5bb67fee2d1684fde970172`.
The resulting-main [native run 48438404397](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48438404397/job/148783251461)
also passed 132 tests with zero skips, including both new PostgreSQL rows.
The [packed run 48438404444](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48438404444/job/148783251820)
passed 49 tests, and [admission run 48438404828](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48438404828/job/148783253315)
passed. The main artifact `16351780570` has API-reported ZIP SHA-256
`2787b4d9ce01433c7dceabe0c91dbb4980e24f1dd617c21cfa572d6bdc5096cc`.
The fresh main checkout/runtime logs and equal source tree were verified.
The main ZIP was not locally downloaded after the executor disconnected;
the detailed byte/receipt audit below belongs to the retained `9bc0ea48`
source-run bundle, whose ZIP was downloaded and hashed before that outage.

EF's qualified producer source is
[`c7add1a6b4149e26742b4e1752a8dd40c0d60ffa`](https://github.com/agent-teams-ai/extension-foundation/commit/c7add1a6b4149e26742b4e1752a8dd40c0d60ffa).
The earlier private contract/planner checkpoint was
[`ae4f6f56c708b1fa1bb15543c419df71dcdbe17e`](https://github.com/agent-teams-ai/extension-foundation/commit/ae4f6f56c708b1fa1bb15543c419df71dcdbe17e);
the owning CI-route correction followed at
[`d6d0292607d9f439566cd8ed9f04fcb4628e1ef1`](https://github.com/agent-teams-ai/extension-foundation/commit/d6d0292607d9f439566cd8ed9f04fcb4628e1ef1).

**Contract and independent author.** The
[v2 semantic cases](../../tests/qualification/candidate-envelope-semantics.test.ts)
exercise document-review and scheduler-quota payloads through the same neutral
carrier. Payload/point swaps, invalid optional payloads and unsupported
operations refuse the complete candidate. The
[existing packed author harness](../../tests/qualification/artifact/author-host.ts)
now builds `@ef-qualification/document-review-contract` separately from
`@ef-qualification/candidate-admission`, generates the schema validator from
the maintained schema, and compiles the independent author against the
installed contract declarations. The Host consumes the packed adapter after
its producer directory is removed. These are private TEST artifacts with
literal exports; the generated validator does not add Ajv or Engineering
Foundation to the author's runtime closure. Focused installed-author execution
passed in 60.56 seconds, with 18 preflight refusals, three receiver refusals,
six evaluations, one effect and 16 schema boundary observations. The three
retained private contract/admission/author archives keep their exact digests.
That local observation is historical focused evidence, not the final owning
gate. At `d6d02926`, the
[hosted package run 48420567194](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48420567194)
passed package job `148720374772` and collector `148721657586`; Node 26 and
Node 24 author archive digests were identical.

The later [c7add1 package run 48425833729](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48425833729)
passed producer job `148739085464` and collector `148740531572`, including
actual Node 26/24 author receipts over the same archives. Retained artifact
`16344717690` has bundle SHA-256
`c36ed7cd25f61b4de40ae9a0747525b8676c87019dfdc3878b1e30a5af540eba`.
The [PR package run 48425837462](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48425837462)
also passed conformance and current package admission. Their core/artifact
source-input subject remains
`4135a1f23620953a51e71cf617951ee72903d1f9b05a2bcd1fad9fc439a05d49`;
the private resolver fix does not change that admitted package closure.

| Qualified private archive | SHA-256 |
| --- | --- |
| `ef-qualification-document-review-contract-0.0.0.tgz` | `3f673cfb7417634caf5ed988a8931baf8e6a2103b04950247e12348f367745a8` |
| `ef-qualification-candidate-admission-0.0.0.tgz` | `bb225a6556887a4ead6ec84bb026401fc224249dd944236e449c93f31724e5cd` |
| `ef-qualification-document-review-author-0.0.0.tgz` | `4c95baa122f7df237bc3b3f1cb1e2686e2b131b3af5daecc5bc6fe0a55e9f57b` |
| `private-c6a-resolver-spike-0.0.0.tgz` | `9c5920f32a4c5cc1c106b1f53d6b0698fb491f6ec050725d157bbf67276a2198` |

The resolver archive comes from the separate CI artifact identified below.
The [LMU retained input record](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/module/fixtures/c6a/package-inputs.json)
binds the contract, admission and resolver archives and 78 selected EF source
inputs; their canonical input digest at `c7add1a6` is
`4f382a4f1566689e13ce8abb5ec2b1895f784b45e588568378b3458a7312eb92`.
The independent EF author archive has its separate EF qualification above;
the LMU journey compiles its own authored four-operation implementation.
These retained fixtures are private byte custody, not a second public
package-admission or trust registry.

**Actual reused solver.** The private Host dependency is
[`fixtures/pubgrub-wasm-spike`](../../fixtures/pubgrub-wasm-spike/README.md).
Its Rust wrapper invokes upstream `pubgrub::resolve`; npm-semver supplies range
semantics. PubGrub 0.4.0 is pinned at
`65355b4a1192c5a0fadb81f301e6dea713ae78d8`, with Rust/Cargo 1.92.0 and the locked
`wasm32-unknown-unknown` build. The
[recorded installed Node result](../../fixtures/pubgrub-wasm-spike/results/packed.json)
retains the earlier local checkpoint: 58 handwritten cases, 98 actual engine
calls and Chromium `not-run`. Do not rewrite that historical result as a new
execution. The full Node/Chromium resolver step subsequently passed in
[hosted run 48420581521](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48420581521/job/148720432068).
Its evidence artifact `16342766756` has SHA-256
`178503f6632d6f9b8bf8ae59c4cf79aad4b7ad890b39c76b4ea81e59f8d2185a`.
That historical aggregate `check` job later failed on stale package-admission
references; the resolver step's success did not make the whole job PASS.

The corrected source has a completed successful
[CI run 48425837433](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48425837433),
including strict build, complete `pnpm check`, Node 26 gate, macOS, Windows,
Docs Protocol and product-source checks. In job `148739283869`, step 8 built
the locked WASM and strictly checked the entire TypeScript 7.0.2 package;
step 10 installed one archive and passed **61 handwritten scenarios and 104
actual engine calls in each of Node 26.12.1 and Chromium 159.0.8154.6**.
Input-order controls, the independent declaration consumer, private-export
refusal and real Worker controls passed. Artifact `16344664993` has bundle
SHA-256 `4b2fba5fbe3c1c17679ba6753a508530a046e5fc6c644bca9270123507546f7f`.
The archive digest above matches the packed SHA-256/SHA-512 receipt and actual
downloaded bytes. Packaged planner source matches the exact commit; JS/WASM
hashes match the retained build receipt.

The Worker positive control accepted an actual completed reply and discarded
the same reply after the receiving owner closed. Node observed native stop in
2.521193 ms; Chromium recorded 1.185 ms until the stop request and separately
observed both Worker execution contexts close. The requested 1 ms deadline is
not a claim of physical termination within 1 ms. WASM is 246,791 bytes with
zero imports; bundled JavaScript is 88,932 bytes. These are measurements for
this artifact, not a production capacity/startup/memory/deadline guarantee or
a cross-environment byte-reproducibility claim. Synthetic inputs alone do not
establish cryptographic catalog binding.
The full Node/Chromium resolver qualifier runs inside EF's existing
unconditional required `check` job alongside the unchanged full `pnpm check`;
an optional independent-job result cannot bypass the ordinary gate.

The policy preserves complete desired roots and exact prior artifacts outside
explicit add/remove/replace/rebind deltas. A prior transitive entry alone cannot
establish peer-provider presence. Required peer edges count when rejecting a
selected functional cycle; `unsupported-selected-cycle` does not claim the
entire universe is unsatisfiable. Optional absence installs nothing. Final
review reproduced a lexical-order depth-budget defect: an already visited
dependency suffix could hide depth. Longest-suffix accounting fixes that
bounded traversal; required/peer refusal and exact-boundary cases passed in
both installed runtimes without another search algorithm.

The package adds no handwritten solver, installer, registry, grant store or
lifecycle owner. A nonblank-line census, including comments but excluding
generated/vendor/docs/locks, measured **130 Rust wrapper lines, 426 TypeScript
implementation/types lines and 594 TypeScript corpus/build/consumer/Worker
lines**. These are delivered private TEST source counts, not the cost of a
production plugin platform.

**Observe and real reconstruction.** LMU checkpoint
[`277511c671cedcdc53d885321e186ca9cd6cd21c`](https://github.com/agent-teams-ai/live-module-updates/commit/277511c671cedcdc53d885321e186ca9cd6cd21c)
extracts the same [queue policy](https://github.com/agent-teams-ai/live-module-updates/blob/277511c671cedcdc53d885321e186ca9cd6cd21c/tests/qualification/composed-document/hosts/observation-policy.ts)
behind thin composed and PostgreSQL adapters. Host queue data and workload
admission remain separate from LMU's work/retirement ownership. There are at
most two live subscriptions, two queued events per subscription, FIFO delivery,
drop-newest overload and at most two observer roots, capped below
`maxActiveWork` to reserve foreground capacity. Unique activation, bound
generation and current authorization are checked inside dispatch and again
after asynchronous preparation, immediately before disclosure. Observer code
receives immutable data and no nested invocation/native port.

The [reconstruction extension](https://github.com/agent-teams-ai/live-module-updates/blob/277511c671cedcdc53d885321e186ca9cd6cd21c/tests/qualification/postgres-authority/observation-recovery.ts)
uses the existing real serving-Host crash case. It first releases foreground A
and proves that the observer alone retains A's LMU work/native resource. After
Host loss, the surviving original Campaign owner joins native disposition;
the successor has a fresh epoch, empty transient queue and new B registration,
with no replay. Missing original native custody still refuses reconstruction.
This is not a fresh in-memory Host passed off as restart evidence.

At this exact checkpoint, [native run 48416735105](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48416735105)
passed the composed Node/Chromium scenarios and PostgreSQL signed
lifecycle/Desktop campaign, including the new Observe reconstruction trace.
Its aggregate job `148706772032` remains **failed** on `source-dependencies`:
`observation-bridge.ts` and `observation-recovery.ts` need classification.
[Packed run 48416735226](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48416735226)
and [admission run 48416736360](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48416736360)
passed. Native evidence artifact `16338889439` has SHA-256
`8f4767821a0f2e6135e602a15053239e02b4996d4ca9b0a4e7a2378f0c4a0c8b`.
The earlier `ba36cbca` native/packed passes remain source-bound history;
neither they nor an individual scenario pass makes this aggregate job green.
The `56336221` successor places the unchanged policy under
[`hosts/observation/policy.ts`](https://github.com/agent-teams-ai/live-module-updates/blob/56336221477becb57b9d12b984503c4ce31bdd3b/tests/qualification/composed-document/hosts/observation/policy.ts)
for the existing source-governance boundary. The focused boundary/rejecting
control and composed installed Node's 79 cases, including 11 Observe cases,
passed. The complete
[native run 48422458798](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48422458798)
then passed job `148727112989`; the
[packed run 48422459131](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48422459131)
and [repository-admission run 48422460094](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48422460094)
also passed. This closes that historical source-classification failure for
that source. The changed continuous bridge has its own completed proof below.

**Signed operation join: executed bounded campaign.** LMU checkpoint
[`56336221477becb57b9d12b984503c4ce31bdd3b`](https://github.com/agent-teams-ai/live-module-updates/commit/56336221477becb57b9d12b984503c4ce31bdd3b)
adds [signed plugin admission, points, author and cases](https://github.com/agent-teams-ai/live-module-updates/tree/56336221477becb57b9d12b984503c4ce31bdd3b/tests/qualification/composed-document/signed-node),
joined by [the installed campaign](https://github.com/agent-teams-ai/live-module-updates/blob/56336221477becb57b9d12b984503c4ce31bdd3b/tests/module/ef-plugin-campaign.ts).
It reads the actual signed inert metadata,
compares catalog/release facts, runs the installed private planner before
evaluation and binds literal exports to each prepared generation: Add output
validation, Observe outcomes, Decorate invocation and Replace formatting.
The candidate includes original-request/current-disclosure checks, held A
callback plus invocation while B serves, rejecting metadata and output cases,
and independent sibling useful work. The local installed signed campaign
passed 24 cases and two deliberate rejecting controls in 49.7 seconds; stock
strict checks passed for its eight signed sources. That checkpoint's complete
hosted native/packed/admission runs above passed. The final `9bc0ea48` native
run also executed the 24 signed cases and two deliberate rejecting controls;
its continuous PostgreSQL proof is recorded separately below.
The authored observer's actual Promise must be passed directly to the existing
queue and retained by its LMU root. A Host-only wait after an already returned
authored callback is not proof of that callback's lifetime. Implementation
review corrected that surrogate before the passing campaign, whose held-A
oracle observed two pending LMU roots: the invocation and authored observer.

The composed signed fixture's `deactivate()` closes only Observe registration;
its other hooks retain their existing binding. Whole-Host shutdown and actual
installation disable/remove are different owner actions. The continuous direct
PostgreSQL profile below now qualifies the latter for the same candidate/lock;
it does not convert every composed or child-process profile into a generic
durable uninstall protocol.

**Continuous PostgreSQL bridge: qualified private C6a lifecycle.** The exact
source is
[`9bc0ea48d8545a3d5a85263e56aa30fbefab3be6`](https://github.com/agent-teams-ai/live-module-updates/commit/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6),
tree `c61396a100ed6065a5bb67fee2d1684fde970172`.
The completed successful
[native run 48436638407, job 148777078840](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48436638407/job/148777078840)
passed **132 tests with zero skips**. Its PostgreSQL result is complete with
**64 distinct rows: 53 passed scenarios and 11 expected rejecting controls**.
These campaign rows are observations within the native suite, not 64 additional
top-level tests. Retained artifact `16350541946`, `native-library-evidence`,
has ZIP SHA-256
`762c748aafc5283cb8fdf1359f9929cc50d0635713c5ccffc5efa759ef902be5`.

Both `installed-four-mode-exact-lock-whole-journey` and
`installed-four-mode-output-validator-no-fallback` passed. The retained
`postgres-authority/results.json`, `installed-plugin-fixtures.json`,
`native-identities.json`, `source-quality.json` and consumer/archive input
records bind the observations to the actual signed artifacts, exact private
TGZ/SRI cohort and source. The 53 native source inputs and 59 quality source
inputs match this commit; the latter used the existing 200-rule configuration.
The actual runtime was Node 24.22.3, TypeScript 7.0.2 and PostgreSQL 19.
The canonical root lock digest is
`2eb96a6113b1f0e2d42cd5ad5dc0cce786533935384020b4e9041ba8599c5815`;
the private candidate-input record digest is
`a02106cb80d73a0676826b917415f501489da341a87fb28e2ced0bcb5cafba95`.
The separate signed campaign passed its 24 cases and two rejecting controls.
These records satisfy zero production Host gates; they qualify the selected
private TEST profile only.

The following receipt hashes identify the `9bc0ea48` source-run bundle.

| Selected signed release | Artifact digest | SHA-256 of canonical plan string |
| --- | --- | --- |
| A, `format-plugin@1.0.0` | `sha256:42d572deb61a1c69e6a95c97db193cef4665e43c9e5bf26deab37f1daed2bebe` | `956ce3aec14f1baea73769dc82295a49141aeb337c8c1cbd4f2dd17d95797322` |
| B, `format-plugin@1.1.0` | `sha256:a6a507eeb8eaaffd64876a2fc192a0af037ca46a6c17585296a726b3d7fb797a` | `8783c85076609b41a62eeeb77bbf387d2b38e8a5ed44ebc7a4511dd698a5ee2f` |

The bridge extends the existing direct signed-document `fullJourney` and
original SQL installation/acquisition owner. One shared verified-data planner
admits the entire inert contribution batch and signed `release.json` before
evaluation. Its candidate universe contains the current prior lock plus the
incoming release; previously verified history does not expand that window.
The four literal exports implement Replace document behavior, Decorate
invocation, Add output validation and Observe outcomes. No new Host, registry,
loader or lifecycle engine is introduced.

| Existing source at this exact LMU revision | Responsibility in the continuous proof |
| --- | --- |
| [Shared planner and receipt reader](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/plugin-contract/plugin-planning.ts) | Verified finite input window, actual installed solver, canonical receipt validation and restore without solving |
| [Signed input preparation](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/module/postgres-plugin-inputs.ts) and [artifact generation](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/artifact-generation.ts) | Actual compiled author, signed declarations/release metadata, whole-batch preflight and four literal exports |
| [Installation reader](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-contract.ts) and [SQL authority](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/schema.sql) | Bounded plan envelope, selected artifact/scope/basis binding, original description and management/acquisition CAS |
| [Installed owner](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-owner.ts) and [Observe adapter](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/observation-bridge.ts) | Bound invocation, actual authored callback Promise, ordinary disable, retained roots and native custody |
| [Continuous journey](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-lifecycle-cases.ts) and [read-only assertions](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-plugin-assertions.ts) | A/rejected B/held A/useful B/disable/remove/restart and invalid output without fallback, with existing native resource observations |
| [Installed PostgreSQL runner](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/module/postgres-authority-e2e.test.ts) | Exact identities, the two named four-operation rows and actual native teardown before a complete result |

The complete canonical plan string is stored as a bounded receipt inside the
existing installation description, under the same PostgreSQL CAS and original
acquisition/management records. It is not a digest-only pointer or a local
lookup. The reader bounds the receipt to 4,096 UTF-8 bytes and the containing
description to 6,144 bytes, checks the exact policy/single-root profile and
binds scope and selected artifact. SQL accepts an install receipt only at its
original expected basis. Preparation/bootstrap reproduce the stored description;
historical lock bytes and basis are not rewritten to a successor revision.
Fresh-process bootstrap re-verifies the original signed artifact and restores
the exact receipt with zero solver calls. Cold A installation performs one
actual solve; only an explicit new install, such as B, plans another selection.

Cold metadata admission checks the original verification owner's open lifetime
and the existing `ready_acquisition` SQL CAS. A disabled domain or its own
in-flight management intent need not already be serving. After asynchronous
Host-WASM loading the owner must still be open; metadata and plan remain inert.
Preparation, evaluation, cohort capture and fresh invocation admission continue
to require current authorization. Successful verification grants no execution authority.

The native journey observed useful A, a rejected B batch with no additional
solve/evaluation, and useful compatible B while both the actual authored A
Observe Promise and A foreground invocation remained held. After ordinary
disable, new calls/registrations refused, queued disclosures changed from one
to zero, and the two already active callbacks remained retained. The activation
drop count increased from two to three without another disclosure. The read-only
A invocation completed legitimately; its actual observer still retained A's
root and native asset until its own Promise settled. Removal refused while
custody was held. The original owner subsequently released its native assets,
preserved the management/publication receipts, persisted removal/tombstones,
and reconstructed disabled/removed state with zero evaluation and no transient
replay. The exact A/B canonical strings remained unchanged. Sibling useful
work and the edited user data survived. Selected B's invalid output failed
through the actual Add validator without choosing an implicit A fallback.

**Historical integration failures and corrections.** The first
[native run 48431675467](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48431675467)
at [`fbbef891`](https://github.com/agent-teams-ai/live-module-updates/commit/fbbef8917bc5a7e50dac285d04776b16db171fc0)
failed before PostgreSQL execution because the shared planner's runtime `.js`
import did not resolve through the TypeScript source-loading route.
[`d6721678`](https://github.com/agent-teams-ai/live-module-updates/commit/d6721678fdc087886f29321212691f3abcddcc64)
corrected that import while preserving staged JavaScript emission.
The next run exposed SQL `CASE` grouping in the description byte budget;
[`449c461e`](https://github.com/agent-teams-ai/live-module-updates/commit/449c461e28622b66a3298bd473eba4e704b6e833)
fixed it. Original refusal diagnostics retained at
[`a2cc2171`](https://github.com/agent-teams-ai/live-module-updates/commit/a2cc21717986077b7fed42c5f8a6faf93510e5b4)
then exposed `installed.authority-denied` during cold metadata verification;
`9bc0ea48` corrected the owner-lifetime/serving-authority boundary.

Before the final hosted run, a focused actual signed probe with `authorize=false`
accepted inert verification with one solver call, refused preparation with zero
evaluation and completed Resources/registry cleanup. PostgreSQL 19 single-user
execution also accepted the actual canonical plan/description. The local
socket-based Host was unavailable; those narrow results were never substituted
for native E2E. The completed hosted run above now supplies that missing proof.

The selected C6a continuous acceptance is closed by this actual same-artifact
journey. The separate existing crash/cohort cases retain their own custody
limits; this direct profile does not add all four hooks to a child RPC protocol.
C6b public admission, production Host adoption and unrelated conditional
profiles remain separate.

### Objective and user-facing promise

First make the contracts that plugin authors, independent consumers and Host
implementers depend on coherent and understandable. The first deliverable is a
**reviewable private contract pack and its qualified reference**. Stable public
publication is a separate milestone. The pack must let an independent author understand:
what can be declared; what the Host promises; how compatibility is decided;
which dependencies and extension relationships are supported; how effects are
authorized; what lifecycle/update guarantees are actually available; and how
unsupported combinations fail before execution.

Preserve the owner vision: plugins are reusable, headless by default, easy to author
by humans and agents, installable and manageable across applications, and may
eventually contribute tools, skills, UI, workers and private state. These are
open-ended typed contributions, not a closed list of categories. Built-in
features may expose deliberate extension points, but ordinary helpers do not
become plugins merely to gain lifecycle machinery.

### Non-negotiable ownership and layer boundaries

| Layer / owner | Owns | Must not absorb |
| --- | --- | --- |
| Get Modular | Neutral declarations, capability/module graph, dependency binding, deterministic composition and immutable plans | Artifact trust, plugin catalog, installation, grants, product state or plugin update coordinator |
| Extension Foundation | Publisher/artifact identity, immutable digest, provenance, signed distribution facts, contribution protocol vocabulary, compatibility metadata and package admission | Product database, product grants, canonical state, product Host, second composition graph or lifecycle engine |
| Live Module Updates | Shared A-to-B replacement operation, generation admission, held work, handover, retirement and cleanup coordination for its qualified profiles | Product authorization, canonical active-head store, installation records or physical isolation it cannot enforce |
| Product Host | Installation intent/state, selected provider, grants/consent, effect authority, canonical state, invocation routing and product recovery | A copied EF trust engine, copied GM graph or copied LMU algorithm |
| Runtime / execution owner | Actual process, Worker, Wasm or realm placement; resource limits, stop and physical cleanup | Product policy or permission decisions |
| UI / frontend owner | Management UX, accessible presentation and client/session continuity | Canonical grants, installation truth or a universal renderer in EF |

A manifest permission is a request, never a grant. Signature/provenance,
compatibility, installation, activation, current grant and effect authorization
are separate facts. Discovery and inspection are inert. Every protected effect
is checked at its actual receiving authority. Extension code never runs inside
a product database transaction. Uninstall does not silently delete user data.

### Contract pack: decisions and artifacts to finish before broad implementation

| Contract area | Required externally understandable result | Default to qualify / decision boundary |
| --- | --- | --- |
| Identity | Distinct publisher, artifact, digest, contract, contribution, installation, provider and runtime generation identities; stable namespaced IDs | Immutable artifact digest; contract identity independent of package version; no identity inferred from class/singleton identity |
| Contribution envelope | Typed, namespaced, versioned descriptors with owner-defined payload schemas; required/optional semantics and bounded diagnostics | Extensible envelope, not a closed category enum or arbitrary untyped service bag |
| Configure + Add | Inert configuration followed by typed contribution to a Host-owned extension point; deterministic cardinality/order/conflict behavior | First supported authoring profile is Configure + Add. Include Add, Observe, Decorate and Replace in the contract vocabulary; each extension point opts into its supported subset and receives separate conformance |
| Compatibility | Exact contract revision/range semantics, required/optional negotiation, unknown-field policy, deprecation and breaking-change rules | Fail closed on unsupported required contracts; optional absence is distinguishable from denied, incompatible or failed |
| Dependencies | Distinguish artifact requirement, Host/peer capability, optional integration, co-install bundle and extension relationship | First profile: one selected version per plugin identity per Host scope; exact lock; no install-order winner, direct private imports or permission inheritance |
| Invocation | Typed semantic operation, input/output/error meaning, idempotency and authority boundary | No universal PluginContext. Use narrow Host-owned ports; add a transport envelope only where a real process/realm boundary exists |
| Authority | Requested permissions, user consent, effective grants, revocation and receiver-side enforcement | Host is authoritative; revalidate mutable authority at each protected effect; grants never flow transitively through plugin dependencies |
| State and custody | Separate canonical product data, plugin-private state, cache and transient handles; schema/version, export, retention and deletion rules | Plugin-private state is separately authorized under a stable installation and explicit schema/lineage with admitted writer identity; uninstall preserves user data |
| Lifecycle and updates | Selected guarantees for install, enable, invoke, update, disable, remove and restart recovery | Reuse LMU for A-to-B; publish only the profile actually qualified (restart-only, drain-and-replace or live replacement). Do not promise arbitrary hot unload |
| Runtime / trust | Explicit trust profile, target, transport, resource budget, cancellation, stop and physical cleanup claims | Keep TypeScript control contracts runtime-neutral; qualify trusted in-process separately from untrusted Worker/process/Wasm/browser/desktop placements |
| UI | Headless behavior independent of optional UI contribution and renderer | No universal UI DSL/renderer selected; UI is a separately negotiated contribution/profile |
| Authoring / publication | Authoring guide, packed imports/declarations, signed artifact flow, conformance runner and independent implementations | No stable public SPI publication until ADR-0011/0015 admission requirements and independent implementation floor are met |

### Ordered contract-first phases

| Phase | Work and concrete output | Exit test | Parallelism |
| --- | --- | --- | --- |
| C0 — source and ownership freeze | Refresh main and open PRs in EF, GM, LMU, Orchestrator, Runtime, Custody and UI Foundation. Map each existing mechanism to its true owner and record exact source/revision. Mark completed evidence reusable; do not repeat E0-E3 or LMU #38. | No planned component lacks an owner, existing-seam search or explicit reason for new code | One owner; short |
| C1 — identity and envelope | Publish draft schemas/types for publisher/artifact/digest/contract/contribution/installation/generation; namespaced typed envelope; inert metadata and strict validation boundaries | Two different consumer-defined contribution payloads work without changing neutral core; tampering/unknown required revision rejected | Can draft in parallel with C2 after identity vocabulary is fixed |
| C2 — operation semantics | Define inert Configure and distinct Add, Observe, Decorate and Replace contracts; per-point support, cardinality, ordering, required/optional behavior, conflicts and diagnostics | Add conflicts reject before evaluation; Observe cannot alter results; Decorate preserves one-shot lifetime; Replace has explicit selection and no implicit fallback. Link each to the runtime acceptance below | Main contract owner; runtime witnesses can follow once their contract is fixed |
| C3 — compatibility and dependency model | Define contract revision grammar, compatibility result, unknown-field/deprecation policy, artifact/peer/optional/bundle/extension relation types and exact lock output | Satisfiable/unsatisfiable/greedy-failure dependency diamonds, cycle, missing peer, optional degradation and incompatible contract cases | Independent research/test fixture after C1 vocabulary |
| C4 — invocation and authority seam | Define typed operation request/result/error, effect boundary, scope, grant reference, idempotency/correlation and receiver authorization responsibilities | Discovery is inert; denied/revoked/wrong-scope/stale-generation effect is rejected at receiver; no ambient service access | Can proceed alongside C3 once C1/C2 are stable |
| C5 — runtime, lifecycle and state promises | Define profile matrix for trusted Node, Chromium/browser, Desktop and untrusted execution; map lifecycle to LMU; define private-state custody and migration boundaries | Each claim names actual enforcement owner and physical evidence; unsupported profiles explicitly refuse; no duplicated lifecycle/state authority | Profile analysis parallel; implementation waits for selected profile |
| C6a — private foundation qualification | Pack the candidate contract and implementation separately; finish installed independent-consumer journey, conformance vectors, author docs and scoped admission record | Named private profile passes positive, rejecting and recovery cases with exact artifacts; remaining public/product work is explicitly handed off | Integrates C1-C5; single integration owner |
| C6b — stable/public admission | Prepare the applicable ADR successor, independently authored SPI implementations, required product evidence and publication/migration policy | Existing ADR-0011/0015 public-SPI floor and owner release decision are satisfied | Later milestone; never a circular prerequisite for C6a or a claim implied by two Hosts sharing one core |

### C1-C2 execution card: contract and operation binding

**Start:** C0 identifies the current candidate, accepted private carrier and
real package/export owners. Keep ADR-0016's existing exact-revision carrier
unchanged until an explicit successor is admitted. The operation-aware v2
adapter is a proposed TEST seam, not an already published migration.

**Write scope:** EF
[`docs/qualification/candidate-extension-contribution-v2.schema.json`](../qualification/candidate-extension-contribution-v2.schema.json),
[`candidate-extension-contribution-v2.vectors.json`](../qualification/candidate-extension-contribution-v2.vectors.json),
[`tests/qualification/candidate-envelope.ts`](../../tests/qualification/candidate-envelope.ts),
its adjacent tests and this plan's design companion. The integration owner
alone changes public exports, package boundaries, root scripts, dependency
pins and admission records when an admitted implementation actually requires
them. Do not create a package for each ID, operation or private helper.

**Current implementation:** EF #84 supplies the two semantic payloads and
separately packed contract/admission/author route described in the
[current checkpoint](#current-private-implementation-and-qualification-2026-12-09).
Use the card below as its acceptance contract; do not create another carrier,
schema generator or author harness to repeat that work.

1. Finish the contract matrix before adding runtime hooks. `schemaVersion`
   selects envelope grammar; positive integer `revision` selects an exact
   owner contract; artifact SemVer selects release candidates. No arithmetic
   implication connects these numbers. Declare compatible contract revisions
   explicitly if that profile is introduced; do not interpret `revision: 2`
   as a SemVer major/range or silently accept new fields.
2. Keep the outer candidate envelope closed and the payload owner-defined.
   Optionality applies only after structural/inert validation. A malformed
   descriptor refuses. An invalid payload for a known supported contract
   revision at an admitted point refuses; a known supported point revision with
   an unsupported operation refuses even when optional. An unknown optional
   point/revision may be omitted under the stated candidate policy. Return a
   machine-readable omission reason without treating it as denial or success.
3. Add two genuinely different semantic payload contracts through the v2
   adapter, with independent validators and incompatible examples. Execute
   both valid paths, swap their payloads/point identities, and prove rejection
   without a selected prefix. Four outer-schema examples and the older v1
   two-consumer proof do not close this v2 integration gap.
4. Retain encoded-byte bounds before parsing and the existing inert snapshot
   budgets. Do not validate plugin-created objects or Proxies. Snapshot trusted
   point definitions and effective configuration before asynchronous work.
   Input order must not become provider priority. The existing 64-entry limits
   are per admitted carrier; a large ecosystem target does not authorize
   bypassing them by silently splitting one atomic admission into batches.
5. Bind each admitted contribution to its exact verified artifact, named
   contract, operation and Host-selected implementation entry. A descriptor
   cannot supply an arbitrary import path, command, grant or priority. Validate
   the complete selected set before evaluation; the real installed test must
   observe that rejected candidates cause zero evaluation/effects. The
   metadata-only test's lack of a selected prefix is a narrower observation.
6. Define the per-point operation subset, cardinality, configuration semantics,
   explicit ordering/selection and failure attribution. Configure remains inert
   preparation. Disable/remove are lifecycle actions; they are not fifth and
   sixth contribution operations. Operation contracts link to the acceptance
   matrix below and to the detailed design rather than copying an alternative
   implementation into each Host.

**Exit:** complete machine-readable structural and semantic vectors; distinct
owner payloads; deterministic refusal/omission; no production API claimed from
TEST evidence. At an independently consumed or replaced boundary, package the
contract separately from its implementation. Keep fixtures and Engineering
Foundation out of that production dependency closure. An ordinary internal
same-release helper still needs no separate package.

**Rollback:** until publication, revise the private candidate in place with its
vectors and author example. Preserve existing admitted artifacts and accepted
ADR bytes. A later public breaking release follows the owning migration and
version policy; do not retain two indefinite public variants to avoid a small
explicit consumer migration.

### C3 execution card: bounded artifact planning

**Owner/seam:** neutral artifact planning belongs at the EF boundary; the Host
supplies installation intent, its authority route, inventory and prior lock.
GM still owns module composition. This card originally began with an isolated
TEST adapter and the
[resolver discriminators](extension-operations-and-dependency-resolution.md#resolver-compatibility-spike-and-stop-rule);
ADR-0016 and this plan did not admit that additional package. The accepted
ADR-0017 successor now owns its exact ordinary-library boundary.

**Current implementation:** ADR-0017 now admits the ordinary
[`@extension-foundation/artifact-planner`](../../packages/artifact-planner/README.md)
package. [`fixtures/pubgrub-wasm-spike`](../../fixtures/pubgrub-wasm-spike/README.md)
is its maintained installed-consumer harness. The following December 9 receipt
describes the earlier private TEST adapter before that package admission.
The same-archive Node/Chromium qualification and complete EF gates passed at
`c7add1a6`; the actual signed-catalog and continuous PostgreSQL joins passed at
`9bc0ea48`. The sequence below is the reproducible acceptance contract for that
completed private adapter, not a new request to implement or survey a solver.

**Input contract before solver code:**

- A finite, closed admitted candidate universe, with snapshot identity, target
  coordinate and explicit selection-window/completeness policy. The catalog
  need not load every historical version, but it must not present truncated or
  missing metadata as a complete universe. Missing data returns
  `input-incomplete`; exhausted limits return `budget-exhausted`. An
  unsatisfiable result applies only to the declared universe, never the entire
  global ecosystem.
- The complete desired root set, prior exact lock/revision, explicit allowed
  change set and selected target. A partial update must preserve constraints
  from unchanged roots and pinned digests outside that set. Report which
  additional dependent changes would be required instead of silently widening
  the update or dropping unrelated roots.
- Exact catalog/release metadata bound to the artifact it describes. Current
  `VerifiedArtifactFacts` verifies publisher, target, scope, contract, loader
  and bytes; it does not already define plugin-release/dependency facts.
  Reuse a digest-bound inert manifest asset through `readAsset`/`copyContent`,
  or the accepted catalog owner's equivalent binding. Compare selected
  release/dependency facts to verified bytes before evaluation. Refuse a
  mismatch; do not add a second verifier or silently re-solve during invocation.
- Fixed Host capability inventory and explicit peer provider identities.
  Compatibility is an input constraint; current grants remain receiver-owned
  authorization and are not a reason to silently search for another provider.

**Algorithm obligations:** npm `semver` interprets ranges once; target selection,
closed-universe validation and fixed Host capability filtering happen before
choice. Snapshot-local integer ranks carry exact eligible versions into the
reused solver. For a peer supplied by a variable selected artifact, encode the
compatible candidate ranks of the explicitly selected provider installation in the
same constraint problem, retaining peer relation provenance. In the first
profile that provider must be explicitly present in the desired roots,
including a provider whose already-installed artifact must remain pinned.
A prior transitive lock entry alone is insufficient. A PubGrub dependency edge can
introduce a package transitively even without calling it a root; guard this
presence before encoding. If provider presence is only conditional on another
selection, qualify that conditional model separately or refuse the profile.
Do not return false unsatisfiable or add an outer homemade search loop.
Deterministic package priority, candidate order and diagnostic order are part
of the policy, not just sorting the final lock.

**Required new counterexamples:**

| Input | Required observation |
| --- | --- |
| Root A`*`; A2 requires Host API `^2`; A1 requires `^1`; fixed Host `1.5` | A1 remains selectable. Choosing A2 then failing a post-check is an incorrect refusal |
| A2 needs selected provider P API2; A1 needs P API1; Host explicitly selects installed P1 | Solve the correlated compatible candidates or report unsupported mapping before adoption; never install another P implicitly |
| Host names peer P outside the desired roots, even if P was previously transitive | Missing-peer/unsupported refusal; encoding the peer constraint must introduce zero new artifacts |
| Update A while unchanged root Z constrains shared dependency D | Preserve Z and D outside the allowed change set; explain required widening if no valid solution remains |
| Complete declared window intentionally excludes an older compatible version | A refusal may be unsatisfiable within that explicit window; do not claim all historical versions were considered |
| A promised page/candidate/dependency is missing or a fetch is truncated | Report `input-incomplete` or `budget-exhausted`; do not treat incomplete input as a complete unsatisfiable problem |
| Catalog says A needs D1, verified artifact metadata says D2 | Refuse before module evaluation; no trust in catalog labels beyond their actual binding |
| Installed lock used while catalog changes or is offline | Invoke from the admitted exact lock without registry lookup; new installs/updates follow the actual trust/freshness policy |

**Bounded feasibility sequence:**

1. Record exact PubGrub commit, Rust toolchain/target, wrapper, npm-semver version
   and package/dependency closure. The source-reviewed candidate is
   `65355b4a1192c5a0fadb81f301e6dea713ae78d8`. Pin a reproducible Cargo lock.
   Do not consume the floating helper branch linked in the design.
2. Compile the narrow wrapper for `wasm32-unknown-unknown`, pack it as a private
   **Host planner implementation dependency**, and import the same packed
   artifact in isolated Node and Chromium consumers. The current Node plugin
   artifact profile rejects executable `.wasm` companion assets; this solver
   experiment must not widen the plugin loader to work around that boundary.
3. Execute the complete existing resolver corpus plus the counterexamples above
   against independently stated expected results. Compare npm/pnpm/Yarn only
   for their applicable behavior; their multiple-version package trees are not the
   oracle for one-version-per-plugin selection.
4. Record compressed/uncompressed artifact and glue bytes, runtime dependency
   closure, cold initialization, solve duration, memory/turn counts and bounded
   diagnostics for named synthetic candidate sets. Use 10, 100 and 1,000
   candidate records as experiment sizes, plus a conflict-heavy case; these are
   not promised production capacities or a required new benchmark service.
   Record machine, repetitions and observed maxima. Establish the actual
   target Host's existing memory/startup/deadline budget before judging fit.
   If no such budget exists, return measurements and an explicit unqualified
   fit decision, not an invented PASS threshold.
5. Qualify cooperative cancellation separately from a hard deadline. A
   same-thread JS timer cannot stop synchronous WASM. A hard deadline uses the
   already responsible Worker/process owner, observed stop and discarded late
   results. If that owner is unavailable, leave the hard-deadline profile open;
   do not create a Worker pool or supervisor in this adapter.
6. Stop after the 1–2 engineer-day feasibility budget with pass, a specific
   failing discriminator, or an unexecuted prerequisite. A missing toolchain
   is not evidence that PubGrub fails. If feasible, stop surveying engines and
   implement the private adapter under its normal admission route. If not,
   evaluate one concrete maintained alternative with the same corpus. A custom
   solver needs an explicit owning scope decision and fresh estimate.

**December 9 planning experiment:** a strict TS 7.0.2 model using existing
npm-semver 7.8.5 reproduced the Host-API counterexample: post-checking newest
A2 rejected, while pre-filtering left A1 `1.0.0`. Four explicit prerelease
cases and equal SemVer precedence for build-metadata variants also matched
the independent expectations. This is candidate-model evidence, not a
PubGrub/OCI/Host qualification. Rust/Cargo and WASM build tools were absent
at that earlier inspection. The later
[actual implementation checkpoint](#current-private-implementation-and-qualification-2026-12-09)
now records a real build and installed Node/Worker results; it supersedes that
environmental blocker without changing the older model's evidence class. The
[retained planning model](extension-operations-and-dependency-resolution.md#bounded-planning-models-2026-12-09)
contains the source and reproduction inputs.

The allowed change set distinguishes additions, removals, digest replacements
at a stable publisher/plugin/target/Host-scope coordinate, and provider-binding
changes. Newly required transitive artifacts count as additions; orphaned
selection entries count as removals. The actual delta must fit the authorized
operations/coordinates and preserve all desired roots. Preview the complete
delta and impacted dependents, then bind Host acceptance to its exact revision.
Existing policy may authorize that delta without another human prompt; the
planner cannot silently broaden it. Removing a lock entry is not uninstall,
cache eviction, data deletion or generation retirement.

**Exit/rollback:** exact lock or bounded typed refusal, with no evaluation,
installation or permission mutation inside the planner. Retain the old lock
until the Host atomically accepts a new one against its expected revision.
Do not rewrite old lock bytes on restart. Parser/solver/target policy changes
create a newly identified candidate and migration decision.

### C4 execution card: invocation, Decorate and Replace

**Start:** the capability owner has defined typed request/result/domain errors,
supported operations and a finite cooperative call. Reuse the
[LMU invocation port](https://github.com/agent-teams-ai/live-module-updates/blob/b1f35277f0806a5f2bc9e16161612f6e981b35aa/src/features/update-operation/application/ports/invocation.ts)
and the
[composed reference](https://github.com/agent-teams-ai/live-module-updates/blob/main/tests/qualification/composed-document/README.md).
The package-root entry is currently private reusable code, not a published
third-party SPI. Do not manufacture a new InvocationFacade in EF.

**Binding order for a callable extension point:** validate Configure and the
complete contribution set; explicitly select its default or Replace provider;
bind the ordered Decorate suffixes around that provider; bind Observe to the
owner-defined outer event boundary. Add is an independent contribution
collection with its own owner aggregation, not an implicit extra middleware
layer. A point supporting only Add need not implement these other operations.

| Responsibility | Concrete rule |
| --- | --- |
| Author | Implements the narrow capability contract and optional typed dependency ports; does not create generations, locks, grants, LMU holds or a generic context |
| Host feature adapter | Captures trusted request/scope and effective configuration; maps the capability to the selected artifact and point; checks current authority at the owning receiver |
| LMU | Selects/reserves admitted generation work, preserves affinity and owns aggregate settlement/retirement |
| Generation implementation | Holds an immutable selected base and decorator list; uses the exact bound request and original resource owner |
| Transport adapter, only when needed | Validates and bounds frames and authenticated channel identity; handles deadline/disconnect/late replies without changing capability semantics |

An ordered chain `[A, B]` means A-before, B-before, selected base, B-after,
A-after. `next` invokes the remaining local suffix under the same bound
context. It is not `BoundInvocation.invoke` and not another public facade
call. Keep one-shot/closed guards in production, join any actually started
downstream promise even if a wrapper returns or throws early, and preserve
the wrapper's original failure. No successful missing-next return unless the
point explicitly admits short-circuiting. A later saved continuation refuses.

Use the eight existing LMU #54 cases as retained evidence. Add only missing distinct cases promised by the selected point: authorized
input/output transformation, malformed output and current authority for the
original request/final disclosure. Short-circuit is off by default. If explicitly
supported, qualify it; otherwise prove refusal of a successful missing-next
bypass instead of building a cache merely to exercise an optional profile. A cached result or transformed input cannot bypass an
owner's scope/grant check. Cancellation remains an owner-specific request;
settling a wrapper does not release downstream work or prove an effect stopped.

Replace selection is explicit before publication. Multiple candidates without
an explicit binding refuse. An already admitted A call retains its entire
A chain while new calls use the published B chain. Current head B alone does
not make that legitimately admitted A work stale. Generation affinity does not
grant perpetual permission: the real receiver still checks current authority
under the selected retained-work policy. If B fails after starting,
return its declared outcome and original effect receipt; never invoke A or a
default as an implicit fallback. A pre-publication invalid B may be rejected
while A remains current; that is a different case from retrying an uncertain
effect after B started.

**Write scope:** private helpers/cases under LMU
`tests/qualification/composed-document/hosts/` and its existing module/native
runner only for the missing witness. Production changes require a demonstrated
gap at LMU's existing feature, not a parallel work counter, lease map, facade or
cleanup registry. EF owns only its neutral declaration/admission delta.
Current authorization and product receipts stay with the selected Host.

**Exit:** independently observed single effect, unchanged unrelated work,
generation-specific resource retention and release, original failure/receipt
identity and declared refusal behavior. The current public LMU outcome remains
`returned / failed / refused`; business commit/unknown and cleanup debt are
separate owner facts. Stop when the selected finite profile is covered.
Streams, detached jobs and returned raw callbacks need a separately owned
lifetime contract before they may be claimed.

**Rollback:** reject an unpublished candidate without changing the current
selection. After publication, use the same Host/LMU update path to create a
fresh generation and attempt referring to a previously qualified artifact/plan,
only if current state/authority compatibility allows;
an old digest is not automatic rollback permission, and an old generation ID
cannot be reused. A selected rollback witness is A → B → C, where C references
the compatible earlier artifact with a fresh generation; it does not undo B's
committed effects. Never reinterpret an uncertain invocation as permission to
run another provider.

### C4 Observe card: independent bounded delivery

**Implemented checkpoint:** LMU #56 now supplies this bounded policy and 11
composed scenarios, with the same policy reused in the real PostgreSQL
reconstruction case. See the [exact source and split CI result](#current-private-implementation-and-qualification-2026-12-09).
The requirements below remain the contract for that implementation; there is
no pending need to build a second event service.

**Start:** use the same composed-document Host and LMU invocation/lifetime seam
as C4. Name one finite source event boundary, queue policy, registration
identity, current disclosure check and foreground capacity before adding a
queue. GM Observation remains a coalescing latest-state facility; the existing
awaited stream receiver remains a stream receiver. Neither supplies this
independent occurrence-delivery contract merely by renaming an API.

The first private reference uses the completed outer capability invocation
as its event boundary. Host-authored `returned`/`failed` records describe that
attempt after the Decorate chain and output validation. A valid short-circuit
may return without calling the base. A failed output validator after an effect
does not mean the effect was rolled back; the effect owner's receipt remains
separate. Internal decorator steps do not each emit another outer event.

1. Enqueue only bounded immutable/redacted data and exact identities: source
   occurrence, subscribing generation and a never-reused subscription-instance
   identity for this activation. Re-enable creates a new instance even if the
   public name and generation are unchanged. An existing unique registration
   object/token is sufficient; do not create a persistent generation counter.
2. Exclude observer-delivery work, its causal descendants and its drop/failure
   diagnostics from the same event-production path by default. The trusted
   Host sets origin; the plugin cannot supply a suppression/authority flag.
   Use the existing diagnostic sink. A bounded queue can stay at one element
   forever, so a queue cap alone does not prevent recursive observation.
3. Keep FIFO per subscription by allowing one delivery at a time for that
   subscription. Define a bounded drop-newest policy for the first witness;
   other policies require their own declared contract. Count and report gaps
   without replay. Do not claim global ordering, durability, audit completeness
   or exactly-once delivery.
4. Start delivery as a separate admitted LMU root. Inside the actual admitted
   dispatch, compare the exact active registration instance and its generation
   to `context.generationId` before callback/disclosure. Recheck current
   authority/scope and apply current redaction at the receiver. A pre-dispatch
   head read does not close the race. After any asynchronous preparation,
   repeat the exact-instance, bound-generation and current-authority checks
   immediately before callback entry. In this in-process reference, the final
   check and payload handoff have no intervening await or untrusted callback.
   Stronger cross-owner atomic disclosure is a separate profile. A changed
   generation/activation drops the old delivery; it is never redirected to the successor.
   Host-owned native preparation also runs only after the initial validation;
   a refused stale delivery must not read the successor's document before
   failing. The callback never receives that preparation closure or context.
5. Keep one aggregate observer admission budget across all subscriptions and
   retained generations, including active callbacks. The first witness exposes
   no nested invocation port to observer code. If a later contract permits
   descendants, charge them to that budget and qualify them before claiming
   reserved foreground capacity. LMU remains the owner of actual work and
   settlement; Host workload admission is not a second lifetime registry.
6. On disable/revoke, close the instance and discard queued/scheduled undisclosed
   events. A running callback is still charged until its admitted work settles.
   Cleanup uses the original lifetime owner. Process restart loses this
   transient best-effort queue; rehydrating an authorized subscription creates
   a new instance and does not replay old events as durable history.

| Required private witness | Independent expected observation |
| --- | --- |
| Delayed/throwing observer | Protected invocation result settles unchanged while observer is held or fails |
| Two queued events in one subscription | FIFO; no overlap within that subscription; no global-order assertion |
| Queue overflow and error diagnostics | Exact bounded drop count/reason; no recursive diagnostic delivery |
| Single finite source event | Finite callbacks, empty queue and zero observer work after settlement |
| Event queued before revoke/disable | No later disclosure from that event |
| Selected-but-undisclosed event, disable/re-enable with same name/generation | Old activation rejected; a new legitimate event reaches only the new instance |
| A event/subscription held while B becomes current | No retargeting to B; callback admitted to A retains A's resource until actual settlement |
| Old-generation observers consume their allowed budget | A new foreground request still obtains reserved capacity; overflow creates no unbounded roots |
| Output-validation failure, and short-circuit only if supported | One outer invocation event with truthful attempt status; original effect/receipt remains unchanged |

**Write scope:** existing LMU private Host/case files and the same installed
Node/Chromium runner. Permit the smallest necessary TEST-only typed delivery
command in `tests/qualification/composed-document/src/features/document-runtime/application/ports/document-operation.ts`,
its entry in `composition/document-runtime.entry.ts` under the same feature,
and ordinary TEST exports. Do not overload `held-view`/`stream` to hide another
operation or change the production LMU API for a missing fixture command.
Use the existing controlled gates and FD/DOM probes for
claims about held work and physical resource release. A small in-memory model
can expose a scheduling counterexample; it cannot establish this runtime exit.

**Measured planning controls:** a strict TS 7.0.2/Node 24.22.3 model with queue
capacity one remained nonempty after 64 callbacks and zero drops; suppressing
delivery-origin events settled after one callback. A second model accepted an
old scheduled delivery when checking only name/generation after re-enable, and
rejected it when checking the exact activation. These discriminate the required
contract rules; they do not implement or qualify Observe. The
[retained models](extension-operations-and-dependency-resolution.md#bounded-planning-models-2026-12-09)
include their source and reproduction route. The
[OTel self-observability guidance](https://opentelemetry.io/docs/specs/otel/self-observability-supplementary-guidelines/#avoiding-telemetry-induced-telemetry-loops)
provides a matching feedback-loop precedent, explicitly non-normative.

**Stop/rollback:** if the current public seam cannot implement one observation,
report the exact missing owner contract/mechanism and smallest counterexample.
Change LMU only for a demonstrated gap in its public invocation/lifetime seam. Do not open a
second event platform, supervisor or work ledger. If delivery is disabled,
foreground behavior continues under its own admitted contract; an already
running callback is not declared stopped. Same-realm cooperative code may still
block the event loop; a hard latency/isolation guarantee needs another qualified
execution profile.

### C5 execution card: state, recovery and profile limits

**Start:** select the exact existing LMU/Host profile and name the durable
installation/head/receipt authority, execution/native owner and user-data owner.
A new environment does not inherit another profile's evidence. Read the
[agent module reference](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/agent-module-reference.md)
and the existing
[PostgreSQL reference decision](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/decisions/0005-postgresql-authority-reference.md)
before copying a recovery pattern.

| State subject | Owner and rule |
| --- | --- |
| Verified immutable bytes and metadata | EF supplies captured facts; verification is not install/activation authority |
| Desired installation, selected lock/head, enablement and operation receipts | One Host canonical owner; expected revision/CAS and original attempt identity at mutation |
| Admitted calls, descendants and retirement | LMU's existing qualified mechanism; no second counter/lease system |
| Physical resources and stop/disposition evidence | Original execution/native owner and exact acquisition/incarnation; empty local state is not evidence of release |
| Plugin-private state | Stable installation-owned namespace plus explicit schema/lineage and admitted artifact/writer identity; do not make every artifact update silently create or erase user state |
| Product/user canonical data | Existing product owner; a plugin never migrates another owner's tables or deletes data on uninstall |
| Observe queue/cache/UI projection | Explicitly transient for this profile; rebuild from current authoritative state, never restore as an audit log |

The private headless reference initially preserves owner data and uses its
existing state model. General plugin-private migration, compatible readers,
rollback of schema changes and cross-product transfer remain separate profiles.
Their future boundary is named now; a migration engine and method on every
plugin are not prerequisites. Export/import transfers declared data and
provenance under owner policy, not grants, credentials or executable authority.

**Recovery acceptance is split by failure boundary:**

| Failure | Retained source/witness | Required interpretation for this plan |
| --- | --- | --- |
| Management commit succeeded, reply lost, serving Host restarted | [installed lifecycle cases](https://github.com/agent-teams-ai/live-module-updates/blob/b1f35277f0806a5f2bc9e16161612f6e981b35aa/tests/qualification/postgres-authority/installed-lifecycle-cases.ts), `installed-management-original-receipt-after-lost-ack` | Recover the original receipt; exact replay does not repeat evaluation/acquisition or mutate state |
| Serving Host crashed while original Campaign native owner survived | [cohort cases](https://github.com/agent-teams-ai/live-module-updates/blob/b1f35277f0806a5f2bc9e16161612f6e981b35aa/tests/qualification/postgres-authority/cohort-scenarios.ts), `cohort-host-crash-recovers-original-native-custody` | Fresh authority epoch joins original cleanup/dispositions, then reconstructs selected B with a fresh acquisition; no reattachment to an old callable |
| Stop completed but its reply was lost | Same cohort source, `cohort-lost-stop-reply-joins-original-disposition` | Reconcile the same stop/acquisition identity; native stop count remains one |
| Original native owner unavailable, changed incarnation, or acquisition never durably bound | [ADR-0005 failure boundary](https://github.com/agent-teams-ai/live-module-updates/blob/b1f35277f0806a5f2bc9e16161612f6e981b35aa/docs/decisions/0005-postgresql-authority-reference.md#serving-host-loss-and-native-owner-loss) and rejecting cohort control | Retain unresolved custody/debt and refuse unsafe reconstruction; a replacement owner's empty map cannot certify old cleanup |
| Direct installed profile loses process with unresolved acquisition | `installed-process-loss-refuses-fabricated-cleanup-and-fallback` in installed lifecycle cases | Preserve selected head and original receipt; refuse invented cleanup/default fallback |
| External business effect result unknown | Capability/effect owner's receipt and reconciliation contract | Do not infer effect rollback from LMU invocation/publication/cleanup status; never retry under a new operation identity |

These rows distinguish source-reviewed existing witnesses from a claim that
every current campaign was rerun for this documentation change. Reuse their
qualified source/artifact inputs under the owner evidence policy; rerun the
affected installed/native campaign when its mechanism or integration changes.
Do not create another crash harness merely because the plan mentions restart.

The historical `277511c6` crash extension established observer-only retained A
before serving-Host loss, original Campaign custody/disposition, fresh successor
epoch/registration and no transient replay. The
[current checkpoint](#current-private-implementation-and-qualification-2026-12-09)
retains its source-census failure and the fully successful `56336221` successor.
The final `9bc0ea48` campaign and fresh resulting-main run also passed the
continuous signed candidate/lock journey through disable/remove/restart.
These are distinct executed observations. None supplies recovery when the
original native owner is unavailable, or extends the direct four-operation
profile into an unqualified child RPC protocol.

**Selected-profile floor:** finite cooperative TypeScript calls, immutable
generation binding, the declared best-effort Observe policy, signed-artifact
admission, useful Node/Chromium reference behavior and the exact retained
recovery profiles above. Browser-local planner qualification is a separate C3
requirement if promised; it is not implied by a Chromium presentation test.

**Unsupported stronger profiles:** arbitrary interruption, hostile plugin
containment, universal Browser/Desktop/native equivalence, native-owner
resurrection, cross-host atomic cutover, general durable event delivery,
transparent state migration and fleet rollback. For each stronger request,
report a typed unsupported profile before evaluation and route the actual
missing mechanism to its owner. A signature, Worker or generic timeout is
not a substitute.

**Exit/rollback:** install A → useful invoke → reject an invalid B without
disturbing A → admit compatible B while A work remains correctly owned →
disable/remove → restart/reconcile with no resurrection or user-data loss,
using the existing joined reference and only missing new cases. Inspect
desired state, selected generation, useful result, uncertainty and cleanup debt
as separate facts. A failed candidate does not change the canonical active
selection. Preserve its original accepted intent, outcome and any retained
custody; a failed post-publication effect does not silently revert the selected
head.

### C6a authoring and SDK delivery card

**Delivered private route, 2026-12-12:** use the
[current authoring guide](../../packages/README.md#authoring-and-qualification-route)
and [accepted-plan coverage](#accepted-plan-coverage). This card retains the
original private-profile acceptance; the later public/product C6b gates are
not closed by that author journey.

**Reuse:** the refreshed
[Engineering Foundation Universal SDK source](https://github.com/agent-teams-ai/engineering-foundation/blob/dbe7710398c9daba7c6bac035039bb760a7f6b9e/docs/reference/universal-sdk.md)
uses Library / Service / Native profiles. Ordinary TypeScript contracts take
the Library route: authored API, ESM exports, emitted declarations, actual
archive and isolated consumer. There is no mandatory generator or RPC. Current
source 4.2.3, guide example 4.2.2 and EF's installed 4.0.3 are distinct;
this plan does not upgrade the toolchain to obtain a helper it does not need.

**Author path:** select an existing owner contract → implement its typed
behavior → declare inert Configure plus the supported contribution →
run that contract's conformance and ordinary package checks → pack/sign →
install through a Host that supports the exact profile. The author does not
write an artifact solver, lock, Host grants, lifecycle manager or platform
integration. Error messages identify contribution, point, expected/received
revision, relation path and remediation without secrets or internal solver
ranks.

| What the author needs | Declare/use | What it does not imply |
| --- | --- | --- |
| Shared TypeScript code used in the build | Normal build/package dependency and its qualified bundle closure | A separately installed or activated plugin |
| A public Host operation | Typed Host capability requirement and narrow admitted port | Ambient service lookup or a grant |
| A capability supplied by another installed plugin | Artifact requirement where installation is necessary, plus explicit capability/provider binding | Artifact presence alone is not activation, compatibility or invocation permission |
| Extend a public point owned by another plugin | Typed extension relationship with one supported operation | Importing or mutating the target's private implementation |
| Optional integration | Explicit optional capability and useful declared absence behavior | Implicit installation, suppression of denial or unsafe optional static import |
| Co-install a convenient set | Explicit selected bundle roots | Functional dependencies or cascading uninstall |

**Use existing fixtures:** start from
[review contract](../../tests/fixtures/packaged-artifact/review-contract.ts),
[review author](../../tests/fixtures/packaged-artifact/review-author.ts),
[review Host](../../tests/fixtures/packaged-artifact/review-host.ts) and
[author/Host qualification](../../tests/qualification/artifact/author-host.ts).
The two existing
[headline](../../tests/fixtures/packaged-core/headline-consumer.ts) and
[quota](../../tests/fixtures/packaged-core/quota-consumer.ts) consumers provide
different owner payload semantics to consider for C1 reuse. Keep their
independent expectations; do not manufacture another product or weaken their
existing scope to make a new test pass.

**Packaging work:**

1. Keep independently consumable/replaced contract and implementation packages
   separate, with deliberate public exports and no implementation/Host/UI
   dependencies in a contract-only install. The package boundary is not a new
   repository, process or release train. An optional coherent entrypoint/preset
   is justified only if the direct journey exposes repeated integration work;
   it must delegate to the same EF/GM/LMU mechanisms.
2. At a wire/persisted metadata boundary, declare one authority for shared
   structural fields and the checked relation between JSON Schema and emitted
   TypeScript types. Owner semantic validators remain responsible for meaning.
   Do not maintain two independent parsers or introduce a universal IDL merely
   to generate a normal authored library.
3. Install the actual archive in an independent temporary consumer with no
   source aliases or author checkout. Prove useful behavior, typed refusal,
   declaration resolution, private-export rejection and optional dependency
   isolation. Where one binary is claimed across targets, use that same archive;
   where builds differ, name and qualify each artifact plus their shared contract.
4. Reuse existing native check/pack commands. Add `sdk:check`/`sdk:pack` aliases
   only at the admitted package boundary where useful, and delegate to the
   native route without executing the same suite twice. Do not invent an empty
   `sdk:generate` command or claim those aliases already exist in EF.
5. Describe one real author journey and four operation recipes with supported
   point examples, failure messages and upgrade instructions. Do not introduce
   category enums for tools, skills, UI or workers. An author adds a new
   owner-defined typed contribution without editing the neutral core.
6. Keep UI optional. A chosen presentation adapter owns accessibility, focus,
   renderer resources and cleanup; ordinary headless imports must work without
   it. Reuse the selected frontend library when that profile is actually
   assigned. No renderer/toolkit implementation is needed to complete C6a.

**Exit:** an independent author can use the contract and package without
organization credentials, a private source checkout, implementation types or
the whole platform. The current private qualification, later stable public
publication and actual product adoption are reported separately. Do not call
one core behind two Host adapters two independent SPI implementations.

### C6a acceptance and evidence matrix

This is the finite completion list for the selected private foundation profile.
All required C6a rows below are closed by qualified or retained source-bound
evidence. **Qualified** means the named source/artifact passed its actual owning
gate. **Retained** means existing proof reused under its input policy, not a new
execution. A later changed input still needs its applicable gate. **Conditional**
profiles and C6b are separate scope, not unresolved requirements hidden inside
C6a. Final EF documentation/delivery checks remain with the owning PR.

| Boundary | Closed selected-profile evidence | Required independent observation and owner |
| --- | --- | --- |
| Inert candidate metadata | Qualified EF `c7add1a6` two-owner semantic/packed generated-schema admission and independent author; retained EF #82 vectors | Preserve distinct malformed/required/optional outcomes without neutral-core changes |
| Verified artifact and binding | Qualified EF author packages and LMU `9bc0ea48` actual signed catalog/manifest/installed-planner join | Actual OCI bytes and manifest assets match selected release/relations before evaluation; tamper/digest/publisher mismatch yields zero evaluation/effects |
| Add | Qualified signed useful/invalid output-validator and cardinality cases, including the continuous PG no-fallback row | Actual validator accepts useful output and refuses a distinct invalid output; conflicting contributions refuse before evaluation |
| Decorate / Replace lifetime | Retained LMU #54 eight cases and main native campaign; qualified signed A/B binding in `9bc0ea48` | Exact chain/A-B/one-shot/early completion/original failure/no-fallback observations; old admitted A keeps its bound chain |
| Decorate authority / transform | Qualified original-request/current-disclosure guards; transforms/short-circuit remain unsupported in the selected private profile | Requests cannot expand authority; changed grants withhold disclosure; malformed output fails without rewriting an already committed effect |
| Observe | Qualified shared policy, 11 Node/Chromium cases, actual authored callback roots and PG reconstruction/disable at `9bc0ea48` | Separate roots, finite delivery, exact activation, post-await authorization, retained callback charge and reserved foreground capacity |
| Artifact solver | Qualified EF `c7add1a6` installed Node/Chromium archive: 61 cases and 104 engine calls per runtime; that exact archive is consumed by the continuous PG proof | Explicit universe, peers, unchanged roots, exact delta, deterministic lock and truthful stop/refusal; signed binding has its own actual join |
| Installed joined lifecycle | Qualified `9bc0ea48` continuous direct PostgreSQL journey and fresh-process exact-lock restore; actual resulting-main rerun passed | Same admitted artifact/lock flows through useful A, rejected B, compatible B with held A, disable/remove and restart; sibling useful work and user data remain intact |
| Recovery / lost replies | Named C5 profiles retained and actual original-receipt/native-custody/reconstruction cases passed in final native qualification | Preserve original management, publication and stop identities and native-owner survival assumptions; unknown custody/effects remain unknown |
| Packaging / author ergonomics | Qualified EF contract/admission separation, independent author, Node 26/24 package receipts, exact retained LMU cohort and installed consumer | Actual isolated packed consumer, no source aliases/private exports/tooling/UI closure; author follows one supported recipe |
| Rollback, UI, streams, hostile execution, state migration | Conditional/separate profiles | Unsupported combinations refuse before evaluation; no unexecuted profile is inferred from the private result |
| Stable public SPI / product adoption | C6b later milestone | Independent implementation and accepted public/product admission; two Host adapters are insufficient |

**Execution route using existing commands:**

| Change | Existing check route | Evidence boundary |
| --- | --- | --- |
| Plan, design or OD prose | EF `pnpm docs:check`, then `pnpm docs:protocol:check` | Catalog, links/metadata, Markdown/spelling and Docs contract; no runtime claim |
| Candidate metadata code/vectors | EF `pnpm qualification:check`; focused typecheck/test route is in the design | Emitted core public import, strict TS and actual metadata vectors |
| Core package/public contract | EF `pnpm packages:check` and `pnpm qualification:core-packed:check`, plus applicable admission | Real package/declarations and isolated installed consumers |
| Signed artifact or author boundary | EF `pnpm qualification:artifact-packed:check` and owning package-conformance workflow | Actual signed OCI/ORAS/Cosign/native tools and installed contract; prerequisites must exist |
| LMU private operation/Host cases | LMU `pnpm check:fast` then `pnpm check` and its current native qualification workflow | Actual owner toolchain, installed Node/Chromium and applicable PostgreSQL/native scenarios; unavailable prerequisites are not PASS |
| Solver private package | Reproduction in `fixtures/pubgrub-wasm-spike/README.md`; full `node ts/qualify.ts` after locked build/strict compile | `--node-only` is partial evidence; missing Chromium must fail the full route |
| Integration / merge | Existing required checks on the final candidate and resulting main, applicable source/artifact evidence | Real successful selected checks; pending, skipped, cancelled and omitted are distinct |

Use each repository's currently adopted toolchain; the inspected EF default is
Node 26.12.1 / pnpm 11.20.0 / TS 7.0.2, while the inspected LMU package uses
Node 24.22.3 / pnpm 11.28.10. These are source observations, not hardcoded
permanent product runtime versions. Do not run parallel package-manager
mutations in one checkout.

For a new witness, record the source, artifact digest, counterpart revision,
scenario, command/run, positive and rejecting outcome, and environmental limit
in the owning PR/evidence route. Add native behavior only where the guarantee
depends on physical resources, storage or transport. Independent expected
results must not be generated from the same decision function under test.
Use existing deliberate defect controls; add a new one only for a distinct
newly enforced boundary.

**Completion:** the required selected C6a rows are closed with actual evidence;
retained proofs remain bound to their inputs and conditional profiles remain
explicit. Stop adding fixtures for this milestone and finish the EF delivery
checks. A later product slice/public release is a separate owner milestone,
not another unfinished C6a step.

### Execution lanes, remaining cost and delivery

EF #82 and LMU #54 are merged historical baselines. LMU #56 is merged and its
resulting-main checks passed. EF #84 owns the remaining documentation/delivery
checks and merge; the C1-C6a implementation/qualification work is complete.
The following lanes preserve the original ownership map, not new assignments.
Do not reopen predecessors or reproduce completed cases. Reuse another active
PR only after verifying its scope and writer.

| Lane | Exclusive write ownership | Starts after | Handoff / dependency |
| --- | --- | --- | --- |
| Contract/admission | EF candidate schema, vectors, semantic adapter/tests and relevant author fixture delta | C0 owner/source inventory | Stable candidate identities/semantics for runtime and resolver adapters |
| Resolver feasibility | Isolated C3 experiment, exact input corpus and measured report; later admitted neutral planner source | Fixed identity/relation/input model | Real pass/refusal evidence and exact lock mapping; no lifecycle changes |
| Runtime witness | LMU existing composed Host, narrow TEST delivery command/entry, scenarios and owning runner | C2/C4 selected operation contract | Observe/policy gap closure using real invocation/resources |
| Integration owner | This plan, design/OD alignment, public exports, shared scripts, dependency locks, admission records and final whole-journey evidence | Continuous; consumes reviewed lane checkpoints | Single coherent final candidate, owner review, merge and resulting-main check |

The implementation lanes proceeded in parallel after shared vocabulary was
fixed. Their final integration used the actual qualified candidate artifacts.
Any later change keeps the same ownership boundaries; it must not substitute
stubs or create a temporary implementation of another owner's mechanism.

**Original pre-implementation allowance, retained for comparison:** the
following table preceded the current private code. It is not a fresh estimate
of work still remaining. The selected implementation and continuous native
qualification are complete. Current work is the EF documentation/delivery gate;
do not budget completed private sources or the passed lifecycle bridge again.

| Originally estimated responsibility | Planned production/integration LOC | Planned TEST/fixture LOC | Engineer-days | Complexity /10 | Expected reliability /10 | Confidence /10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| C1-C2 semantic payload bridge, binding and minimal author contract | 100–220 | 180–320 | 1–3 | 4 | 8 | 6 |
| Observe bounded Host adapter, registration/disclosure policy and existing lifetime integration | 160–300 | 320–600 | 2–4 | 6 | 8 | 6 |
| Conditional PubGrub-WASM metadata/rank/lock/diagnostic adapter and packed Node/Chromium proof | 450–810 | 900–1,600 | 5–9 | 6 | 8 | 3 |
| Original invocation/Decorate/Replace semantic mapping | 80–180 | 150–300 | 1–3 | 4 | 8 | 6 |
| Contract-only package and independent author journey delta | 40–100 | 180–320 | 1–3 | 4 | 8 | 6 |
| **Original bounded allowance, conditional on admitted reuse** | **830–1,610** | **1,730–3,140** | **10–22** | **6** | **8** | **4** |

These are engineering estimates for one experienced engineer with available
prerequisites and focused review, not measured reliability or a calendar
promise. The C3 row includes its 1–2 day feasibility budget; do not add it
again. Scope includes the named metadata binding and exact delta, but assumes
reuse of the real catalog/verifier/execution owners. If a new owner primitive
is necessary, name and re-estimate that gap rather than hiding it in glue.

Already implemented EF 305 TEST LOC and LMU 190 TEST LOC plus 21 wiring lines
are retained baseline, not new work to budget again. Do not subtract those
test lines mechanically from production estimates. At the original planning
checkpoint the table replaced the earlier whole-slice allowance; it is not added to
the old 5–9k ceiling or to the 1,200–2,110 / 2,150–3,650 alternative.

The delivered private witnesses add **zero production LOC** while they remain
TEST-only. C3's actual nonblank source census is 130 Rust wrapper + 426 TypeScript
implementation/types + 594 TypeScript qualification/build lines, including
comments and excluding generated/vendor/docs/locks. It is not a whole-platform
census. The original Observe allowance of 350–600 TEST LOC remains historical.
Do not promote fixture code to production merely to match a planning estimate;
reused helpers count once.

The 450–810 / 900–1,600 solver line replaces, rather than adds to, the older
250–600 / 500–1,000 ready-reusable-resolver allowance. No compatible ready
engine had been qualified when that estimate was made. Actual installed
Node/Chromium qualification and the exact-archive continuous PostgreSQL journey
have passed; production adoption remains separate. Product O2–O9 integration, independent public
SPI implementations, new catalog/native mechanisms, deployment, UI/isolation,
migration/fleet work and generated/vendor/docs code are excluded. Thus this is
not the total production plugin-platform cost.

**Promotion and rollback:** C6a has qualified its private candidate. Before
production exports/package materialization, record the applicable ADR-0016
successor scope and accepted topology; move only proved neutral semantics.
Do not export the TEST adapter unchanged, turn its conservative wrapper/byte
budget into a public limit without review, or retain indefinite v1/v2 paths.
Public stable admission is C6b and keeps the accepted independent implementation
and product floor. These are real boundary decisions; routine implementation
and already authorized merges need no repeated permission request.

### Candidate admission checkpoint, 2026-12-09

PR #82 established an executable candidate-v2 metadata path in the existing
qualification suite: JSON → EF inert snapshot → Ajv schema → owner point,
revision and operation support → existing EF matcher. The
[candidate qualification scope](extension-operations-and-dependency-resolution.md#executable-candidate-admission-qualification)
names its source, commands, exact private policies and remaining limits.
The increment adds no production runtime code or public exports. The helper
and tests are about 305 handwritten TEST LOC; implementation complexity 3/10,
expected reliability within this metadata-only scope 8/10, confidence 8/10.
These are review judgments, not a runtime-readiness score.

All 12 structural vectors are now part of a committed executable route, with
separate cases for four operation discriminators, required/optional behavior,
scope, revisions, duplicate identity, inert/byte limits and refusal without a
selected prefix. C1/C2 admission can be rerun from a clean checkout. EF #84's
two-owner semantic and packed-contract successor is described in the
[current checkpoint](#current-private-implementation-and-qualification-2026-12-09).
Metadata admission, actual resolver execution and runtime operation evidence
remain distinct; none alone closes C6a or public C6b.

The four-operation runtime work extends the existing
[LMU composed-document reference](https://github.com/agent-teams-ai/live-module-updates/blob/main/tests/qualification/composed-document/README.md)
with private typed decorators and generation-owned observation. Keep its
existing GM construction, LMU update operation and native lifetime probes.
Discriminate A-in-flight/B-new-work, early decorator completion, queued-event
revocation and no implicit Replace fallback. Do not build a parallel runtime
Host or make product implementation a prerequisite for this foundation test.

The bounded Decorate/Replace successor is tracked in
[LMU PR #54](https://github.com/agent-teams-ai/live-module-updates/pull/54).
Its eight private TEST cases reuse the existing composed Host and native
FD/DOM probes; the owning PR and its exact-source receipts report execution
status. Observe delivery, resolver qualification and public-SPI admission
remain separate. These runtime cases do not turn this metadata adapter into
a production implementation of the four operations.

### Detailed operation and dependency design, 2026-12-09

The proposed semantics are maintained in
[Extension Operations, Dependency Resolution and Invocation](extension-operations-and-dependency-resolution.md).
This is the current design companion for C2-C4, not an accepted ADR.

**Owner preference:** include Add, Observe, Decorate and Replace in the first
contract vocabulary. Qualify their different semantics explicitly; do not
collapse them into one callback mechanism. Implement only the operation types
needed by each owner-defined extension point. First profile recommendation:
Add + read-only Observe + explicitly ordered Decorate + explicitly selected
single-provider Replace. Decorate/Replace must not imply monkey-patching,
install-order precedence or arbitrary hot unload.

**Dependency planner recommendation:** reuse npm `semver` for TypeScript-side
range semantics and the existing OCI/ORAS/Cosign/catalog authority. Yarn Core
has been source-inspected and disqualified for the required range solver:
`Project.resolveEverything` selects the first candidate without global
backtracking. The private PubGrub-WASM package now implements the finite
Host/peer relation model; its actual signed OCI metadata join and continuous
installed PostgreSQL lifecycle passed at `9bc0ea48`. pnpm is a behavior/reference
benchmark only, not an assumed reusable dependency. If PubGrub-WASM is not
viable, return with measured footprint, portability, startup and licensing
evidence and obtain the owner decision before implementing a bounded
Host-owned solver. Do not reuse GM's module graph as an artifact resolver.

**Earlier whole-slice estimate (retained for comparison):** the later
[pre-implementation allowance](#execution-lanes-remaining-cost-and-delivery)
superseded this table at its planning checkpoint. Both are historical bands;
current delivery follows the completed evidence matrix instead of budgeting
private implementation again. These overlapping estimates must not be summed.

**Original handwritten LOC bands:**

| Slice | Production | Tests |
| --- | ---: | ---: |
| Add / Observe / Decorate / Replace contract semantics and conformance | 500–850 | 800–1,300 |
| Artifact metadata + exact lock adapter, assuming reusable resolver | 250–600 | 500–1,000 |
| Invocation facade integration beyond existing LMU behavior | 250–450 | 450–750 |
| **Combined bounded slice with reusable resolver** | **1,000–1,900** | **1,750–3,050** |

A conditional PubGrub-WASM implementation would instead budget the
dependency solver adapter at 450–810 production LOC and 900–1,600 test LOC
(estimate confidence 3/10 before the WASM build/packed-consumer spike). With
that option, the combined bounded slice is provisionally 1,200–2,110 production
LOC and 2,150–3,650 test LOC. This is an alternative to, not an addition on top
of, the 250–600 reusable-resolver adapter. Do not budget both.

These estimates exclude existing EF verified-artifact code, npm `semver`,
OCI/ORAS/Cosign, GM composition, LMU invocation/update logic, product grants,
catalog implementation and UI. They are planning ranges, not a line-count
quota. Do not budget duplicate functionality. Estimate confidence is 5/10 for the
reusable-resolver adapter and 3/10 for PubGrub-WASM until C0 source/owner
inventory, catalog metadata compatibility and the packed WASM feasibility spike are complete.

### Implementation after the contract pack

The selected C1-C6a path below has been implemented and qualified. It records
what was delivered and the boundary for future work; it is not a new backlog.

1. C1-C2 used the existing EF core/verified-artifact packages, two owner payload
   semantics, separate private contract/admission archives and an independently
   compiled author. Discovery remains inert.
2. C3/C4 reused actual upstream PubGrub, npm-semver and narrow Host-owned
   invocation ports. EF, GM and LMU keep independent ownership/dependency closure.
3. C5/C6a joined the real candidate artifacts, exact persisted lock and all four
   operations through useful A, rejected B, held A/useful B, disable/remove and
   restart. The source run and resulting-main native proof passed.
4. Complete the existing EF documentation/delivery gate and authorized merge.
   Do not publish provisional TEST metadata or create a new public package as
   part of this mechanical closeout.
5. Schedule C6b public SPI/product adoption only under its explicit owner scope
   and admission evidence. Product adapters do not redefine the neutral contract.
6. UI, draft/build/preview, hostile Worker/process/Wasm isolation, state migration
   and cross-product transfer remain separately assigned profiles. Their
   architecture boundaries are named; they are not missing C6a implementation.

### PR and execution policy

- Organize three delivery outcomes: contract/decision/conformance packet,
  admitted implementation plus packed consumer, and joined profile plus author
  documentation. They are not a mandatory count of PRs. Prefer one coherent
  active PR per owning repository, batching dependent fixes; split only at a
  real ownership, admission, reviewability or independent rollback boundary.
- Within a change set, batch related files and tests. Do not split documentation,
  types and their direct conformance fixtures into cosmetic PRs.
- Do not combine unrelated repository ownership changes merely to reduce the
  displayed PR count. Cross-repository changes remain in the owning repository,
  coordinated by one integration owner and linked to the same milestone.
- Commit and push useful checkpoints. Run fast local checks first, then the
  required full checks once per meaningful HEAD. Do not wait idly for CI to
  start independent work; do not call queued/running checks PASS and do not
  rerun unchanged workflows just to poll.
- No automatic reviewer assignment. Preserve required checks and actual branch
  protection. Use only an already applicable review/merge route or an explicit
  owner exception; self-review is never a GitHub APPROVED review. On December 9
  the owner explicitly authorized completion and owner merge of this selected
  C6a work without another confirmation, including EF #84 and LMU #56; the
  earlier EF #82 permission is retained history. This is bounded to these PRs
  and their selected private scope. Before each merge, verify the actual actor,
  existing permitted owner bypass/review route, exact head and required check
  results, then record the route used. Do not remove a gate, invent an APPROVED
  review or infer blanket permission for future work.
- Keep each phase's exact scope, source revisions, decisions, LOC/test estimate,
  positive and rejecting scenarios, commands, evidence and next executable step
  in this plan/PR. No separate duplicate roadmap.

### Ten improvement passes and final agent handoff

The owner requested ten substantive improvement passes. The integration owner
applied these ten passes, with two rounds of read-only criticism from each
specialist where applicable and a final integrated review. These are
documented plan revisions, not ten GitHub approvals or ten completed runtime
implementations. Multiple findings from one reviewer are not relabeled as
independent reviews.

| Pass | Question / concrete finding | Applied improvement | Review or falsifying evidence |
| --- | --- | --- | --- |
| 1 — scope and current truth | Historical handoffs looked active; public admission depended circularly on a future product | One current entry, explicit baseline/remaining status, private C6a versus public C6b | Contract reviewer identified the cycle; accepted ADR floor retained |
| 2 — identity and contract fidelity | Contract revision was called a major version; v1 consumers could be mistaken for v2 semantic proof | Exact integer/revision separation and two-owner semantic bridge card | Current matcher/schema/tests inspected; no false C1 completion |
| 3 — dependency correctness | Post-selection Host checking could miss A1; incomplete candidate universe and unbound release metadata were underspecified | Pre-choice compatibility, explicit universe, exact asset binding, complete roots and bounded WASM experiment | Strict TS/npm-semver counterexample; current artifact facts/loader source |
| 4 — invocation and composition | Four operations could be implemented as one callback bus or recursive facade calls | Explicit provider → Decorate suffix binding, narrow Host mapping and retained LMU work ownership | Existing invocation source and LMU #54 native witness |
| 5 — observation behavior | Queue size did not prevent feedback; re-enable could revive stale delivery | Trusted origin filter, unique activation instance, exact in-dispatch checks and finite queue/work acceptance | Two strict TS scheduling/identity models and OTel precedent |
| 6 — recovery and data | “Restart” hid distinct failure boundaries; artifact-based state identity could erase continuity | Original-receipt/native-owner matrix and stable state lineage with explicit writers | Exact installed/cohort source and ADR-0005 |
| 7 — author ergonomics | Architecture did not say what an author declares or which SDK tools to reuse | Six short relationship recipes, existing author fixture paths and Library-profile packed delivery | Refreshed Universal SDK source; no generator/runtime SDK duplication |
| 8 — E2E and evidence | A PASS count could hide missing policy cases; rollback/intent/disclosure traces remained ambiguous | Retained/remaining/conditional matrix, actual commands, preserved durable intent, fresh rollback generation and no async disclosure gap | Second operation/contract critique; precise failure traces |
| 9 — cost and parallel work | Completed tests and alternative resolver budgets could be counted twice; shared writes were unassigned | Exclusive lanes, exact handoffs, conditional remaining LOC/time/ratings and explicit API promotion | Dependency reviewer re-estimate; reused 516 TEST/wiring lines not budgeted again |
| 10 — integrated dry run | Older “public implementation first” wording and merge policy contradicted the current route | Reconciled current sequence/navigation/OD, conditional profiles and finite stop; retained reproducible models | Final source/link/command/status review, independent feedback and owning Docs/CI gates |

**Implementation review after those ten passes:** the source work exposed and
fixed additional concrete boundaries without relabeling them as more completed
plan rounds. Observe guards native preparation before a stale delivery can read
a successor and preserves the original preparation receiver. Solver review
added opaque-identity and 32-bit WASM-budget controls, explicit peer presence/
rebinding and functional-cycle refusal. Final review reproduced a lexical-order
depth-budget defect; longest-suffix accounting and required/peer/exact-boundary
cases corrected it in both installed runtimes.

Signed-join review narrowed the callback command profile, distinguished
observer deactivation from Host shutdown, added invalid-output behavior and
preserved sibling useful work. A discarded authored observer Promise was
corrected: the queue awaits the actual Promise, not a Host-only surrogate.
The lifecycle audit preserved the original same-artifact/lock exit and then
closed it with the continuous PostgreSQL journey, rather than combining
unrelated profile passes.

Native integration also exposed a lifecycle/SPI boundary error: cold inert
metadata verification incorrectly required a serving domain. The correction
uses original owner lifetime plus the installation SQL CAS at that step;
preparation, evaluation and fresh invocation admission retain current
authorization. An actual
signed cold probe accepted metadata with serving authority denied, then refused
preparation with zero evaluation. Source-loader and SQL-expression corrections
remain recorded with their failed attempts. The final native source/main runs
passed; these implementation findings are not extra plan rounds or independent
GitHub APPROVED reviews.

**Next executor, start here:**

Read actual PR/check state first. Once EF #84 is merged and its applicable
resulting-main gates succeed, this handoff is complete; no C6a implementation
or delivery work remains. The steps below apply only until that close condition.

1. Read the completed C6a matrix and exact source/artifact evidence first.
   EF #82, LMU #54 and LMU #56 are merged; the selected C1-C6a implementation
   and native qualification are complete. Do not reopen or reimplement them.
2. Finish EF #84's existing documentation/delivery gates on the actual candidate,
   using the unchanged full Docs Protocol route. Runtime evidence does not
   substitute for that gate; report actual completed results without replacing
   the required protocol with a partial lint result.
3. Use the already authorized merge route after checking the actual actor,
   exact head and required results. Verify EF resulting main and report actual
   source, package, merge and check identities. LMU resulting-main qualification
   is already recorded above.
4. Preserve the exact deliberately retained `c7add1a6` resolver/contract cohort
   in LMU. A later documentation/package README change can produce different
   archive bytes; its own gate qualifies that archive without rewriting the
   earlier receipt or forcing a redundant consumer repin.
5. Keep C6b stable/public SPI, product adoption and unrelated conditional
   profiles visibly separate. New implementation starts only from a separately
   selected owner scope or a concrete new defect; no missing C6a runtime work
   remains in this handoff.

### Scope discipline / stop conditions

Do not build a marketplace, universal package manager, general workflow engine,
second registry, second permission store, universal service container, generic
renderer, plugin-owned product migrations or arbitrary code-replacement system
as prerequisites. Do not add a mechanism merely because a competitor has it.
Use a concrete consumer requirement, an owner, a contract and a discriminating
test before expanding scope.

The finite current completion is C6a: a qualified private contract pack with
clear boundaries and one useful installed headless journey through the real
shared implementations. Broader profiles and stable/public C6b follow through
their own admission, without silently changing foundational semantics.

## Current work and agent handoff, 2026-12-06

This December 6 handoff retains the E0–E6 baseline and original evidence.
The [accepted-plan coverage](#accepted-plan-coverage) owns current delivery
status and the next owner; this section does not restart those phases.
The original source review inspected main `65233d072c7010938b1d641ff70b1341769d76fb`.
The package implementation in #70, content transfer in #75, planning proposal
in #76, independent author qualification in #79 and its hardening/owner-scope
clarification in #80 subsequently merged. Refresh actual main and remaining
open changes before any edit, handoff or merge; the recorded hashes identify
observations, not adoption pins.

**Execution priority:** retain the admitted E0–E3 private profile and its E6
package evidence; do not implement those mechanisms again. Compare any claimed
E4/E5 gap with the existing LMU #38 installed reference at its owner. Follow the
[experimental continuation](#first-useful-experimental-plugin-2026-12-07) and
its stop rule. No product implementation or release is the next EF assignment.
Select only a demonstrated missing EF-owned contract/mechanism; if there is
none in the assigned profile, report the completed evidence and the remaining
external or separately scoped decisions instead of inventing another fixture.

| Source and scope | What can be reused | Next boundary and owner |
| --- | --- | --- |
| Inspected EF main | Accepted decisions, two private provisional libraries and verified package/byte-transfer qualification | Follow the effective owner decision in the actual checkout; do not import unpublished candidate packages as if released |
| [EF #70](https://github.com/agent-teams-ai/extension-foundation/pull/70), inspected `8e267427c96013a29f66521f7b2e0ddc565a8969` | Private core `matchContributions`, Node adapter `createNodeArtifactVerifier` / `verify` / `evaluate`, evidence verifier and its scoped ADR-0016 packet; candidate [execution table](https://github.com/agent-teams-ai/extension-foundation/blob/8e267427c96013a29f66521f7b2e0ddc565a8969/docs/architecture/plugin-delivery-plan.md#workstream-a-execution-2026-11-26) and [public package guide](https://github.com/agent-teams-ai/extension-foundation/blob/8e267427c96013a29f66521f7b2e0ddc565a8969/packages/node-artifact/README.md) | Merged implementation evidence; durable installation, public SPI and production Host admission remain separate |
| [EF #75](https://github.com/agent-teams-ai/extension-foundation/pull/75), inspected `9ae84346952d66ef60070f94598828530a2d005f` | Candidate `VerifiedNodeArtifact.copyContent()` transfer through the Node adapter's public root | Merged byte-transfer implementation; LMU owns exact installed-artifact join, and no process-isolation claim follows from copyContent() |
| [EF #76](https://github.com/agent-teams-ai/extension-foundation/pull/76), merged `6da9fb7e` | Contract-first packaging, dependency/extension semantics and cross-owner acceptance proposals in this plan | Resolve the applicable OD-003 choice before dependent public exposure; a merged proposal does not accept a new ADR |
| [EF #79](https://github.com/agent-teams-ai/extension-foundation/pull/79), merged `371f8304` | Independent Configure + Add author, packed contract and implementation, actual signed OCI and installed disposable Host; source-bound package admission | Bounded TEST evidence only; do not promote its private metadata or receiver to product policy |
| [EF #80](https://github.com/agent-teams-ai/extension-foundation/pull/80), merged `89e0a35f` | Hardened private author metadata, exact rule cardinality, pre-await settings snapshot and owner-approved fixture-first stop rule; resulting-main CI, Docs and package conformance passed | Reuse this evidence, do not repeat the author fixture or start the deferred product candidate |
| [LMU #38](https://github.com/agent-teams-ai/live-module-updates/pull/38) | Joined signed EF factory, GM construction and existing PostgreSQL/native lifetime owner; incompatible successor refusal, crash recovery, disable and removal | Reuse the joined reference; LMU and the actual Host retain lifetime and durable authority |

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

### Intended consumers and acceptance

Before implementation, record concrete scope for Runtime v3, Orchestrator, Platform, a future frontend host and an independent external library consumer as applicable. Use small real seams and independent fixtures, not full applications as incubators. Prove neutral dependency closure and packed imports, different consumer-defined contribution schemas, no execution on discovery, denial before protected effects, generation/custody failure cases, and the chosen replacement profiles. Keep actual adoption separate from intended coverage. Stabilization/publication still requires the accepted independent implementation and conformance floor. Resolve the specific ADR-0015/OD-003 admission delta before production code; do not silently reinterpret immutable decisions or start a competing lifecycle library.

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
4. A's replaceable strategy accepts one explicit replacement; duplicate or
   ambiguous replacements fail, and installation order does not change outcome.
   Qualify this foundation case now under the December 9 contract-first
   programme; a later product consumer is not its entry gate.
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
These November 30 ranges retain their narrower historical scopes; use the
December 9 planner estimate above for the current four-operation slice.

| Slice | Reliability | Confidence | Complexity | Production LOC | Test LOC |
| --- | ---: | ---: | ---: | ---: | ---: |
| Artifact dependency metadata + exact resolved lock adapter | 9 | 8 | 5 | 250–600 | 500–1,000 |
| Public extension-point contract + add-only composition | 9 | 8 | 4 | 200–450 | 350–700 |
| Decorator/replace semantics (historical narrow slice) | 8 | 7 | 6 | 200–500 | 400–800 |
| Host adapter from verified artifact contributions to GM/Host graph | 9 | 8 | 5 | 150–350 | 300–600 |

**Current order, superseding the November 30 deferral:** include all four
operations in the first candidate contract and qualify their distinct semantics
in bounded foundation fixtures. Artifact resolution, optional/peer capability
checks, co-install intent and typed extension points retain their own cases.
Product support and public publication still require their owner/profile gates.
Do not make every package a plugin or every module an independently
distributable artifact.

The first candidate vocabulary now includes Add, Observe, Decorate and Replace;
each point declares its supported subset. Remaining owner choices include the
admitted artifact range profile and any need for more than one selected version
per plugin identity (the current recommendation is one). Record those choices
in OD-003 before dependent production API work. This proposal does not alter accepted ADRs,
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

**Current contract-first direction, 2026-12-09:** Configure + Add remains the
existing supported authoring baseline. Add, Observe, Decorate and Replace all
belong in the first candidate contract vocabulary and bounded qualification;
their foundation fixtures do not wait for a product consumer. Each point opts
into its supported subset, while production/public support retains the actual
owner, profile and independent-conformance gates. Arbitrary monkey-patching,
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

The first contract vocabulary includes Add, Observe, Decorate and Replace.
This table separates that complete contract model from the smaller runtime
subset an owner chooses to implement and admit at a particular extension point.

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
| P2 — after concrete demand | PF-12–15: additional production Decorate/Replace profiles beyond the first reference qualification, multi-version graph, solver expansion, index optimization and scaled support | Trigger on an actual owner extension point, unrepresentable valid graph, measured bottleneck or support burden; the first four-operation contract and reference qualification remain in C1-C6 |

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
The shared candidate contract defines the Decorate/Replace vocabulary; each
profile still needs owner-defined behavioral, failure, authority and lifetime
qualification, with one explicit selected replacement and no arbitrary removal
or interception.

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

## Workstream A execution, 2026-11-26

Historical execution record for #70; the current delivery route is the
[accepted-plan coverage](#accepted-plan-coverage). The original
remaining-acceptance entries below are not current merge assignments.

The owner authorized implementation, repeated review/corrections and ordinary
merge, and then required one PR. [EF #70](https://github.com/agent-teams-ai/extension-foundation/pull/70)
is the sole EF change. The planning text below remains the reviewed assignment;
this dated section records its concrete execution and the later one-PR constraint.

| Step | Implemented surface | Remaining acceptance or continuing boundary |
| --- | --- | --- |
| A0 | ADR-0016 accepted packet and official baseline entry; exact private package ownership | Preserve accepted bytes and original admission obligations |
| A1 | Authenticated evidence adapter, closed source inventory including the executed packed fixture, policy binding, preparation/admission separation and 83 rejecting/accepting controls; actual hosted proof collection and live provider verification | Current online admission and complete repository gates retain their separate evidence |
| A2 | Neutral contribution feature, two independent owner schemas, package root/types, clean installed consumers and source-bound online admission | Complete owner/source/managed admission and ordinary merge |
| A3 | Real OCI/ORAS/Cosign adapter, closed descriptor/data checks, current-authority typed evaluation and native process custody; local and hosted packed Linux campaigns passed on both selected Node runtimes, including 21 signed/transport rejection cases; online admission passed | Complete repository gates and ordinary merge |
| A4 | Public-root installed campaigns, declaration/deep-import controls, actual Foundation source-boundary fixtures and successful hosted current-source evidence | Complete repository gates |
| A5 | Scoped FMS enforcement and source rejection controls; EF routes authors to GM's authoritative consumer quickstart | The GM copyable-template erratum remains with GM; it is not changed in this single EF PR |
| A6 | Public facts/binding contract, tested-archive handoff and independently verified five-scenario combined LMU receipt at `47c17f95` | Full repository admission gates and ordinary merge; the bounded joint fixture claims no staging-failure recovery |

The [qualification report](../research/packaged-foundation-qualification-2026-11-26.md)
holds concrete commands, source/tool identities, observed results and the
managed-cohort closure mismatch. No gate is waived. Source checks with isolated
supported Foundation 4.0.2 qualify that selected mechanism; they do not change
this consumer's managed pins or certify its failed transition.

The Node adapter owns only verified facts, captured bytes and typed evaluation.
One selected invocation requests current authority immediately before importing
captured bytes. Compatibility, signatures, installation and receiver-side effect
authorization remain distinct. The Host owns retained work, attempt budgets,
effect grants, module construction and cleanup after evaluation. Native command
deadlines are finite; this API does not claim cancellation or physical module
unloading. The core remains independent of Node, GM and consumer domain types.

Implementation changes to legacy JavaScript are deliberately small bridges:
owned package-scope recognition, scaffold preparation, actual admission injection,
explicit compiler/layer topology and inert-descriptor inspection. New behavior
and qualification are maintained in strict TypeScript. The substantial FMS
checker and its tests were migrated together; no parallel parser or module
resolver was added.

## Captured-content successor preparation, 2026-11-29

The selected I.2 follow-up in the
[LMU competitive implementation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/competitive-extension-implementation-plan.md)
uses the existing verified-artifact owner. The bounded candidate is prepared
against EF #70 source `a44b97e3d2d753ddfea713bb879ffd7227b32cce` separately from
its active delivery. It must be rebased and qualified after that delivery's
actual acceptance before publication or dependent integration. No existing
receipt is carried forward as proof of these changed bytes. ADR-0016 and the
accepted custody/authority decisions remain unchanged.

The candidate adds `VerifiedNodeArtifact.copyContent()`: existing frozen facts
plus fresh caller-owned module and companion byte copies in original manifest
order. Verification retains the raw module before decoding; `evaluate()` and
`readAsset()` keep their current behavior. There is no refetch, path handoff,
loader callback, additional verification owner, lifecycle registry or new
package. Copying is inert and confers no receiver authority.

The existing packed qualification will compile the actual installed public
declarations and exercise raw UTF-8/BOM preservation, mutation isolation,
structured-clone buffer transfer and useful execution in an ordinary Node child.
The TEST recipient checks separately supplied expected facts and the exact
closure before import, rejecting changed module/assets, missing, duplicate,
extra or reordered files, and substituted facts. An actual emitted copy-alias
mutation must pass its useful baseline, fail the exact isolation oracle and be
restored before the clean baseline passes again. Native setup/import failures
cannot qualify that rejection.

All new maintained logic is TypeScript. The one TEST recipient has an exact
development boundary for its checked data import; production source policy and
the original native, semantic, compiler and package gates are preserved.
Source review, strict compilation, docs checks, the complete installed native
campaign and source-bound admission remain pending for this prepared successor.
The ordinary child proves byte delivery, not native keeper/init custody,
sandboxing, current grants or the later joint consumer profile. Those owners
must bind the received bytes to their accepted protocol and actual release proof.

### Current delivery route, 2026-12-05

Historical December 5 checkpoint; #75 subsequently merged. Follow the
[current phase handoff](#current-work-and-agent-handoff-2026-12-06) for work.

EF #70 is accepted at [protected main `e9f8871`](https://github.com/agent-teams-ai/extension-foundation/commit/e9f8871fe0505f2312a8c4e18a48e2035f0c700f).
[The captured-content successor, PR #75](https://github.com/agent-teams-ai/extension-foundation/pull/75),
is reconciled onto that source. Its current qualification uses the accepted
ordinary portable Docs 0.7.1 route and requires fresh package conformance/admission
receipts for its own source and archives. The November 29 preparation above
retains its historical source and pending observations; it is not current
delivery evidence. Dependent adoption follows accepted #75 and remains subject
to the receiving owner's native custody, authority and cleanup gates.

## Workstream A: packaged extension foundation, 2026-11-26

The owner requested two substantial implementation plans before broad module
adoption, with one executor per concern. This is the proposed assignment for
**executor A, the author of the coordinated plans**. Executor B continues the
[LMU complete-operation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/first-operation-implementation-plan.md),
starting with the [installed-consumer proposal in LMU #8](https://github.com/agent-teams-ai/live-module-updates/pull/8).
The [shared foundation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/foundation-delivery-plan.md)
owns sequencing between the streams. E0–E6 below remain this stream's detailed
steps; this section assigns a substantial bounded delivery rather than another
roadmap. Proposed cross-repository sections are read from the paired Draft PRs
until merged; their exact reviewed heads belong in the PR descriptions.

### Result and implementation boundary

Deliver a useful, admitted private pre-1.0 contribution/artifact foundation:
one neutral core, the missing package-evidence verifier, a qualified Node
artifact adapter where its dependency boundary warrants it, and installed
consumer conformance. The ordinary reusable library stays independently usable.
At this November 26 planning baseline production implementation was absent;
the TEST compatibility matcher was evidence, not an accepted production
contract. The admitted private successor is now recorded in ADR-0016 and #70.
This historical assignment is not a request to implement it again.

This work is **E0–E3 plus the applicable package/conformance part of E6**.
E4/E5 durable installation, product grants/custody and a production plugin Host
retain their named owners and separate implementation budgets. Their contracts
are considered now; their absent stores or enforcement cannot be represented by
successful stubs. Public npm publication remains deferred by the owner.
Private package use, public release, stable SPI and product admission are
different delivery states.

Inspected planning sources: EF `a1b5007ae4777bb5b01adab35a9ee83546a62333`,
GM `50a7148387a3c01163b319da76052ba07e0dbd84`, and LMU
`a780597acd3fcae2936a2a258241f1da7ce62f94`. Refresh the actual main/PR heads
before implementation. These observations are not dependency or adoption pins.
EF's managed Docs cohort work in organization
[PR #434](https://github.com/agent-teams-ai/.github/pull/434) remains separately
owned; this stream does not copy or replace its managed files.

### Contracts to establish before dependent feature expansion

| Contract boundary | Workstream A result | Refactoring it prevents |
| --- | --- | --- |
| Module authoring | Reconcile GM's copyable consumer profile with its current reviewed quickstart; bind existing CMS/FMS and Conformance checks to actual source scopes | Projects copying incompatible cohorts or putting GM/provider types into application code |
| Contribution compatibility | Accepted owner-defined identity/revision and required/optional rules, trusted payload validation and precise refusal/omission results | Copied contract maps, a closed plugin-category enum or per-product compatibility engines |
| Artifact facts | Immutable artifact and executable-closure identity, actual provenance and supported target facts | Confusing a mutable package name or successful install with verified executable bytes |
| Authority boundary | Separate compatibility, trust, installation, grants and permission at the receiver; pass only the facts each consumer needs | A universal boolean grant, service bag or a second canonical permission store |
| LMU handoff | Exact candidate/loader binding and ownership transfer through an outer adapter; cleanup and invocation remain with their existing owners | A second update algorithm inside EF or public raw instances retained across replacement |

Keep existing GM rules: permanent capability IDs, revision changes for every
value-type change, complete transitive feature contracts and separate capability
bases. No new capability SemVer negotiation, `/v2` identities, handwritten wire
tokens or mandatory Effect migration is selected. Reuse existing Foundation
source facts/policy and GM Conformance before adding any shared tooling.

### Delivery packages and exits

| Step | Substantive delivery | Required exit before its dependent step |
| --- | --- | --- |
| A0 / E0 | Record the concrete EF-A/C/V/P packet in OD-003; prepare the smallest necessary admission successor and contract examples | Exact package/profile owner and selected supported behavior; affected immutable clauses and preserved obligations identified; required acceptance recorded |
| A1 / E1 | Implement the existing topology CLI's missing authenticated evidence adapter, including its strict source coverage | Genuine immutable evidence accepted; wrong digest/source/run, false repository independence, unavailable evidence and unsupported basis rejected |
| A2 / E2 | Implement one neutral contribution/compatibility feature and its actual package/catalog/admission records | Two materially different owner schemas work without neutral dispatch edits; invalid or required-unsupported metadata refuses before evaluation; actual package is admitted |
| A3 / E3 | Integrate the selected OCI/ORAS/Cosign route and exact verified executable closure | Real artifact verification, safe staging and known typed loader binding; tampering, wrong target/publisher/scope and changed executable bytes refuse at the claimed boundary |
| A4 / E6 subset | Qualify packed public roots/declarations, external consumers, source boundaries and the artifact-to-typed-entry path | Useful behavior and independent no-evaluation/no-effect negative witnesses, exact artifacts and target-specific receipts; no checkout aliases or TEST-helper runtime imports |
| A5 / GM owner follow-up | Correct the copyable adoption route and qualify applicable existing checks in the new EF scope | Reviewed cohort and source coverage agree with the example; rejecting controls catch forbidden imports, omitted boundaries and stale configuration; no product pin rollout |
| A6 / shared join | Supply the admitted package and exact verified artifact facts to executor B's integrated fixture and review their meaning | One combined trusted Node artifact-to-update scenario uses both real implementations; each stream retains its own evidence and the joint run has a separate receipt |

A5's GM adoption correction starts immediately alongside A0/A1; its later label
does not put ordinary module authors behind artifact work. A1's verifier work
can proceed independently of LMU. The first substantive A2
package, catalog/admission records and actual candidate evidence land together;
an empty package is not an earlier milestone. A3 can use a direct trusted digest
route without building a catalog product. Node artifact loading stays outside
the neutral core. Core/browser portability and a Node-specific loader are
separate claims. Use no production credentials or real user effects in fixtures.

At A5, correct the demonstrated GM template drift against its owning current
route rather than choosing fresh versions from memory. The inspected template
still names Core/Assembly 0.3.0 and Resources/Conformance 0.1.0, while the
inspected quickstart names 0.8.0/0.8.0/0.2.2/0.5.2. Recheck before editing.
This is a small GM-owned follow-up, not permission to change another project's
accepted pins. Existing active consumer work must be reused, not overwritten.

### Ownership and exact collaboration boundary

| Surface | Primary executor | Coordination rule |
| --- | --- | --- |
| EF core, package policy/evidence verifier, artifact adapter and EF qualification | A | Follow E0-selected source/package roots and strict coverage; maintain the real verifier, not a parallel admission gate |
| EF OD-003 and necessary successor decision | A | B supplies operation/profile evidence; acceptance remains with the actual contract owner |
| GM template/cohort correction or demonstrated public mechanism gap | A, in GM | B supplies a minimal reproduction and required guarantee; no private import/copy or simultaneous upstream edit |
| LMU operation, public invocation boundary and all LMU fixture integration files | B | A supplies reviewed contracts/artifacts; no concurrent edits to the portable-document packer, qualification or source-check files |
| Cross-library qualification Host | B, in LMU | A reviews EF facts and trust binding; B owns the one complete-operation scenario and effect/lifetime witnesses |
| Product canonical state, grants, custody and deployment | Actual product owners | This programme names required seams; it does not implement or migrate those products |

Before code, agree semantics for immutable artifact/closure identity, contribution
identity/revision, current authority, candidate/attempt binding and cleanup
completion. These are a handoff checklist, not a new mandatory shared manifest
or a fixed TypeScript API. EF produces validated facts; a consumer-owned outer
adapter maps them to existing GM construction and the LMU-owned operation.
Neither GM nor EF neutral core imports the other. LMU's inner operation imports
no EF TEST helpers or product-private state. Artifact admission does not grant
an effect; the actual receiver still enforces current authority.

One executor owns each shared-file edit at a time. Record the current SHA,
changed paths and next step in the implementation PR before handoff. A required
upstream correction is implemented at that owner while independent assigned
steps continue. No new generic SDK, registry, resolver, supervisor, workflow
language, renderer or repository per diagram is part of this assignment.

### A6: verified artifact handoff

The outer Host adapter consumes the installed
[`@extension-foundation/node-artifact` public root](../../packages/node-artifact/README.md#public-root-and-typed-binding)
and its [actual contracts](../../packages/node-artifact/src/features/verified-artifact/contracts.ts).
The LMU owner delivers the preparation, invocation and authority ports in
[LMU #9](https://github.com/agent-teams-ai/live-module-updates/pull/9).
This mapping introduces no shared manifest or additional runtime interface.

| EF value | Host-owned mapping to LMU |
| --- | --- |
| `ArtifactRequest` and verified `facts` | Select an immutable repository/digest, publisher key, target, scope and known export binding; verify their agreement during preparation |
| Manifest digest and layer facts | Bind the candidate's `closureId` to that exact artifact plus the fixed Host construction recipe and dependency cohort it uses |
| Contract and positive integer revision | Map only the known owner contract to LMU's contract ID and revision string; for an agreed revision `1`, the matching LMU value is `"1"` |
| `evaluationId` | Retain the distinct evaluation identity for evidence; the LMU attempt, generation and canonical head revision keep their own owners |
| `evaluate({ contract, revision, loader, authorize, validate })` | Use the exact verified export tuple, synchronous current evaluation admission and the Host's trusted export guard; later effects still use current receiver authority |

`CompatibilityPort.check` remains inert. `PreparationPort.open` creates the
inert owner synchronously; verification, evaluation and GM construction run
inside its captured `PreparationCustody.prepare`. Return the coherent callable
through `PreparedGeneration.invoke`, with nested calls using LMU's supplied
invocation context. Admit the initial generation through the same Host checks
before transferring its existing lifetime to `createUpdateRuntime`.

The current artifact profile accepts one self-contained ESM bundle. An unbundled
GM entry with static imports does not satisfy that profile. A known exported
factory can receive borrowed Host ports and participate in the existing GM
construction adapter. The useful operation must execute that verified factory's
behavior. Neither the artifact nor its export guard supplies a second update
coordinator, permanent effect permission or hostile-code containment.

Use the existing Resources owner for actual acquisitions and recovery.
`ArtifactCleanupError.stagingDirectory` identifies unresolved staging custody;
register recovery of that exact owned directory and preserve debt if recovery
fails. An observed preparation failure alone does not discharge it. Verification
normally removes its private staging child and returns captured bytes. The
adapter has no abort signal or whole-operation deadline: await its original
flight, including native process closure, before reporting preparation cleanup.
The finite cooperative profile also makes no Node module-cache unloading claim.

The [package profile](../../packages/node-artifact/README.md#supported-profile)
and [native tool inventory](../../tests/qualification/artifact/native-tools.ts)
identify the qualified environment and executable hashes. Protect those native
executables and the existing staging root under Host custody. Provisioning
tooling stays outside the installed consumer's runtime imports. Its closed
dependency inventory includes the package's exact `es-module-lexer` dependency;
an isolated install cannot assume warm registry metadata.

B owns the actual combined signed-artifact-to-update fixture, useful B result,
retained A work, exact cleanup and tampered/refused candidate witnesses. Its
joint receipt binds both libraries' source and package bytes, the actual runtime
and native tools, and the selected artifact/Host binding. EF's independent
[qualification evidence](../research/packaged-foundation-qualification-2026-11-26.md)
does not establish that joint result or ADR-0011 durable installation.

### Estimate for this assignment

This is a bottom-up planning estimate for A0–A6, excluding the LMU implementation.
P includes handwritten runtime, integration and admission tooling; T includes
meaningful tests/fixtures. These ranges replace, rather than add to, the
overlapping November 25 core/wiring estimate for this selected scope.

| Work | P LOC | T LOC |
| --- | ---: | ---: |
| Contribution compatibility and diagnostics | 600–1,000 | 900–1,500 |
| Neutral artifact/admission fact contracts and validation | 500–900 | 700–1,200 |
| Evidence verifier and installed CLI integration | 800–1,400 | 1,000–1,800 |
| Node artifact verification, staging and typed boundary adapter | 700–1,300 | 1,100–1,900 |
| Packed consumers, source-policy integration and EF-side handoff | 300–600 | 1,000–1,700 |
| **EF subtotal** | **2,900–5,200** | **4,700–8,100** |
| Small GM adoption-route follow-up, only where existing checks need it | 0–150 | 0–350 |

Total assigned band: **2,900–5,350 P plus 4,700–8,450 T**, approximately
**7,600–13,800 handwritten lines**. A prose-only GM correction reuses existing
checks and needs zero new tests; add controls only for a demonstrated guard gap.
Existing helpers reused unchanged, generated,
vendored and documentation lines are excluded. Joint LMU Host code belongs to
executor B's integration allowance, not this EF-side handoff row. The EF row
includes its own installed consumers, not a duplicate of LMU #8.

Allow approximately 35–65 engineer-days for one experienced engineer with focused
review and the selected dependencies available; parallel agents change elapsed
time, not the existence of the work. Estimate confidence is 4/10 until A0/A3
discriminators finish. Fitness U=9/10, expected reliability within this declared
scope N=8/10, complexity C=7/10 are judgments, not measured readiness.
Substantive legacy-checker migration, missing upstream primitives, repository
admission, registry provisioning and native release operations need explicit
additional estimates if the source inventory demonstrates them. No LOC target
justifies a new abstraction or duplicate implementation.

### Readiness and scope limits

Projects can expand ordinary static module code after their accepted CMS/FMS
profile, public contract surface, ownership rules and applicable deterministic
checks are usable. They do not wait for A3 or complete LMU if those capabilities
are irrelevant to that scope. New extension consumers require the applicable
A0–A4 contract/package proof and their own authority integration; live-update
consumers additionally require executor B's selected completed operation.

The combined A6/B7 result is an update of an EF-verified artifact in the selected
trusted Node qualification Host. Package installation or verified artifact
staging does not establish ADR-0011 durable extension installation. That stronger
claim needs the actual E4/E5 owner mechanisms and their separate admission.

The delivery does not claim durable installation stores, a production Host,
stable public SPI, Desktop containment, hostile-plugin execution, full catalog
federation, state migration, cross-process recovery or fleet adoption. Their
boundaries constrain contracts now; supported implementation follows their
existing owner phases. In particular, ordinary uninstall cannot erase canonical
user data, and a disposal result cannot claim physical termination.

Before implementation, review the actual coordinated plan twice from ownership,
failure/security and packaging perspectives, correcting material findings.
Implementation then has its own exact-source reviews, complete applicable
checks, ordinary merge and actual-main verification. Plan review or successful
documentation CI is not execution of these phases. Record review/source/check
receipts in the owning PR instead of maintaining a second readiness ledger.

## Implementation sequence, 2026-11-25

The owner requested detailed implementation phases before uncertain mechanisms
are built, repeated independent critique, and visible open questions without
stopping unrelated assigned work. This sequence is a proposed execution plan,
not acceptance of a public contract, a production Host or an admission successor.
E0–E6 are local planning identifiers, not runtime states or mandatory packages.

**Historical entry state (2026-11-25):** the package catalog was empty. The
private preflight and finite Node fixture preceded the admitted ADR-0016
packages. See the [current phase handoff](#current-work-and-agent-handoff-2026-12-06)
for delivered work and the active experimental scope. Keep the phase exits
below as acceptance references; do not reopen completed implementation.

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

At the November 25 planning baseline the
[topology checker](../../architecture/checks/package-topology.mjs) required
`verifyAdmissionEvidence` for a nonempty catalog, while its CLI did not supply
that verifier. The missing adapter was subsequently implemented in #70; the
[package qualification checkpoint](#2026-12-04-package-qualification-checkpoint)
and #79/#80 retain actual online admission evidence. The steps below describe
the existing mechanism's acceptance, not another implementation task. The
[overview](overview.md#package-admission) retains its publication obligations.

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
At that checkpoint this superseded the earlier dated gap summary. It is now
historical; follow the [current phase handoff](#current-work-and-agent-handoff-2026-12-06).
Original inputs and receipts stay unchanged.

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

**Historical November 24 integration gap (subsequent #70/#75/#79/#80 and
LMU #38 evidence is linked in the current phase handoff):** select a representative
contribution and traverse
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

## 2026-12-04 package qualification checkpoint

The two provisional ordinary-library packages have now passed a fresh source-bound package-conformance campaign after reconciling the EF #70 branch with current main and regenerating the lockfile on the exact Node 26.12.1 / pnpm 11.20.0 toolchain.

- Core contribution package: two independent installed consumers passed; proof and artifact are recorded in the [qualification successor](../research/packaged-foundation-qualification-2026-11-26.md#new-source-bound-proof).
- Node artifact package: signed OCI artifact qualification passed through the installed public package; the same exact artifact passed the LMU consumer runtime and byte-identity comparison.
- The current package admission verifier re-read the exact push run, job-step log bytes, immutable workflow, repository identity and current source-input digest and passed on the updated PR head.

This closes the existing ordinary-library package evidence/admission increment only. It does not select or admit the production extension Host, public SPI, durable installation/grant store, hostile-code isolation profile, revocation/retirement guarantees, production UI renderer or product authorization path. Those remain governed by OD-003 and their respective owner plans.

The earlier proposed independent Host continuation is superseded by the
joined LMU #38 reference and the EF #79 author qualification above. A separate
EF lifecycle fixture would duplicate those mechanisms. Both results remain
TEST evidence, not production adoption.

### First useful experimental plugin, 2026-12-07

Owner clarification: finish the reusable module/plugin system before starting
product-specific plugin implementation or releasing real plugins. The existing
Orchestrator sandbox-manifest summary in
[OD-043](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/open-decisions/OD-043-extension-lifecycle-catalog-and-hot-update.md#first-orchestrator-adoption-journey)
and [ADR-0121](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/decisions/0121-first-server-manifest-summary-profile.md)
remains a later consumer candidate, not the next implementation task. Its
accepted product policy is unchanged. No Orchestrator-specific port, code,
schema, grant source or Host is needed for the foundation increment.

**Practical fixture-first execution.** Use the existing small neutral document
capability, independent Configure + Add author path (#79), and joined signed
EF/GM/LMU reference ([LMU #38](https://github.com/agent-teams-ai/live-module-updates/pull/38)).
A fixture may simulate business behavior and consumer-owned input; use actual
shared packages and their public seams for the mechanism being qualified. Keep
one reusable scenario and extend or simplify it only for a distinct missing
guarantee. Do not create another Host, registry, resolver, permission store,
lifecycle engine, universal SDK or fixture framework.

- Exercise an independently authored, packaged and verified experimental
  plugin, exact compatibility and dependency selection, useful Configure/Add
  behavior, explicit optional omission, denied effects and unrelated work
  preservation. Retain the existing source-bound negative evidence.
- Reuse the existing LMU installed journey for activation, compatible A-to-B
  replacement with held A work, disable/removal, original receipts, cleanup
  and crash/restart recovery. Fast in-memory tests cover ordinary decisions;
  native execution and durable storage are needed only for claims whose
  physical or transactional behavior cannot be established by a simulation.
  The existing PostgreSQL reference is test-Host infrastructure, not a
  production dependency of LMU or a required backend for every plugin.
- Before adding a test or adapter, name the missing observable behavior,
  existing owner and public seam, why retained evidence is insufficient,
  and the smallest positive/refusing observation that distinguishes it.
  Reuse an existing fixture, command, and oracle whenever possible.
  Remove redundant experimental scaffolding when its purpose is met.
  A passing mock cannot replace a missing real mechanism.
- Finish substantive reusable mechanisms, not an expanding catalogue of
  experimental consumers. No new fixture merely for coverage count, another
  product name, or a line-count target. The initial 5–9k handwritten LOC
  envelope including tests is a ceiling to challenge through reuse, not a
  quota; re-estimate an actual missing owner primitive separately.
- Preserve separate identities for artifact, contract revision, installation
  and generation, and keep authority at the receiving owner. Do not make
  this fixture's compact JSON or one-rule cardinality a general Add contract.
  Stable SPI, broader runtime/containment, UI and other plugin categories
  retain their owning acceptance routes; unsupported claims remain explicit.

**Stop rule for experiments:** when the selected foundation profile has the
required useful installed journey, distinct failure/recovery controls and
exact-source evidence through the real shared implementations, stop adding
fixtures for that profile. Record remaining mandatory system gaps at their
actual owners and implement only those gaps. Once the requested module/plugin
system scope is complete and reviewed, obtain the owner's separate decision
before starting real product plugins or releasing them. Neither a green test
suite nor this execution note authorizes stable SPI or production adoption.
Existing accepted decisions and admission gates remain unchanged.
