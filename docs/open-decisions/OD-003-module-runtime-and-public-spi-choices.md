---
id: OD-003
type: open-decision
status: open
owner: architecture
summary: Records the prioritized live application and portable plugin vision, including durable user changes, with unresolved host, SPI, interruption and state migration choices.
related:
  - ADR-0001
  - ADR-0011
  - ADR-0013
  - ADR-0014
  - ADR-0015
  - ADR-0016
  - ADR-0017
  - ADR-0019
---

# OD-003: Extension Host, Public SPI, And State Migration Choices

<!-- cspell:words PubGrub -->

For current work selection, use the delivery plan's
[current plugin work and evidence](../architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence).
The dated entries below preserve their decision and evidence scope. Resolve an
assigned choice at its actual owner and link an existing accepted resolution
instead of treating older open wording as a new decision request. The plan's
[six boundaries before wider authoring](../architecture/plugin-delivery-plan.md#scale-pre-mortem-and-earliest-irreversible-boundaries)
organize the next scoped packet; they do not adopt a public API or supersede an ADR.

**Owner continuation, 2026-12-11:** after the completion audit, the owner
explicitly requested the remaining plugin foundation work, including research
and detailed plans, without integration into real projects. Another agent owns
module implementation. The completed private author journey in #86 is one
finished profile, not the full assignment. The current plan includes catalog
authority/trust, registry interoperability, author/resolver delivery and selected
Browser/Desktop/untrusted qualification. Accepted ownership, package admission
and stable-publication gates remain in force.

**Historical PR #86 scope:** reuse the shipped exact tuple matcher in the signed
independent author journey and refresh source-bound qualification. That work
is complete; its narrower interpretation does not exclude the current remaining
EF work. It admitted no public contract or product Host.

## Project integration foundation, 2026-12-13

The owner assigns practical foundation use by projects before their concrete
features, with detailed scope/review and end-to-end implementation. Another
agent owns supported EF release/publication. The
[current project integration plan](../architecture/plugin-delivery-plan.md#project-integration-foundation-2026-12-13)
selects two demonstrated ordinary-library type corrections and an editable
project composition through the existing EF/GM/LMU mechanisms. An actual exact
artifact plan and captured project configuration must drive the useful graph;
the consumer must not delegate its Host to a hidden TEST implementation.

This is the authorized private foundation continuation within the existing
package and ownership boundaries. It creates no sixth production package,
generic SDK/runtime, catalog service or product authority store. Product-specific
semantics, actual Target/grant/confirmation integration and stable/public SPI
admission remain at their owners. Preserve accepted ADRs and source-bound
historical evidence; the dated entries below retain their original scope.

## Author contract and independent development, 2026-12-12

The owner explicitly authorized pre-adoption breaking corrections, deeper
research, parallel implementation and independent end-to-end review in
[EF #93](https://github.com/agent-teams-ai/extension-foundation/pull/93).
The [current plan](../architecture/plugin-delivery-plan.md#author-contract-and-independent-development-2026-12-12)
selects a pure semantic owner contract, separate EF declaration and narrow GM
descriptor profiles, a distinct LMU invocation facade, and a generated private
development kit using the existing disposable Host. An ordinary author supplies
their own local TypeScript project and does not implement TEST globals or edit
EF fixtures. This is a delegated private implementation choice within the
existing owners; accepted ADRs and production exports are unchanged.

The [research and release packet](../research/plugin-author-contracts-and-independent-development.md)
records alternatives, executed falsifiers, caller/provider obligations and
exact release exits. The retained LMU archive remains selected while LMU #69
works on its own foundation. No generic SDK, sixth production package,
real-product integration or public publication is selected here. Public-point
qualification, the actual baseline promotion and registry-consumer proof stay
with their named owners; private kit success cannot satisfy those exits by
renaming a TEST fixture.

## Bounded Wasm and private readiness continuation, 2026-12-12

[ADR-0019](../decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md)
selects a distinct verified Wasm capture in the existing Node artifact package,
joined to the established finite Extism/Wasmtime TEST executor. Its exact sum ABI
belongs to the consumer, not production EF. The
[reviewed R4–R6 handoffs](../architecture/plugin-delivery-plan.md#reviewed-r4-resource-and-renewal-handoff)
cover aggregate capacity, orderly active renewal, independent guide
reproduction and exact private-candidate support/migration. These are delegated
implementation choices within the current foundation assignment. They admit no
production Host, public SPI, public support/deprecation window or product
integration; the corresponding owner policies remain open.

## Accepted private catalog and planner route, 2026-12-11

The owner explicitly selected catalog option A and delegated the planner route
to the implementing agent. [ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
authorizes exactly the two catalog packages and the private artifact planner.
The planner uses option A: the unchanged official ordinary Foundation plan plus
an exact package-local WASM asset/build/compiler delta. This reuses the existing
qualified engine without introducing a generic generator or waiting for a new
upstream Foundation release. The portable catalog has no runtime dependency; the
planner declares its exact SemVer dependency and verifies the installed closure.

The following alternatives and costs are retained as the decision record. They
are no longer a request for an owner choice about these three package identities.
Source implementation, genuine archive qualification and protected delivery
remain separate from owner authorization. [PR #87](https://github.com/agent-teams-ai/extension-foundation/pull/87)
completed those package delivery gates; its
[resulting-main record](https://github.com/agent-teams-ai/extension-foundation/pull/87#issuecomment-7636062391)
retains the exact source and checks. No real product, catalog service,
GM/LMU implementation, production runtime or stable public SPI is admitted here.

## Private catalog admission proposal, 2026-12-11

**Historical proposal, resolved by ADR-0017.** The following text records the
qualified TEST candidate and alternatives considered before the selected package
admission. It is not an instruction to repeat that decision or materialization.
The [OD-002 candidate](OD-002-catalog-security-and-offline-operational-parameters.md#executable-strict-expiry-candidate-2026-12-11)
already implements deterministic authority routing and standard TUF verification
for connected and strict-expiry offline readers. The catalog-to-OCI fixture joins
real signed metadata to the existing independently installed artifact consumer.
The [source-bound checkpoint](../architecture/plugin-delivery-plan.md#executed-candidate-checkpoint-2026-12-11)
records successful catalog and installed-artifact jobs on `7b00f34b`. Moving that
code into a supported package is a separate admission result, not another
discovery spike.

ADR-0003 assigns portable contracts, verification primitives and conformance to
EF; ADR-0004 already decides exact/longest-namespace/explicit-default routing
and no fallback. The current assignment authorizes implementation, correction
and qualification of those mechanics. It does not reopen their accepted owners
or require an approval for each adapter function.
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
admits exactly two named packages, so a supported additional boundary needs an
explicit scoped admission successor. This proposed packet supplies that concrete
choice without inventing an owner acceptance.

### Proposed minimal owned surfaces

| Boundary | Proposed package and role | Cohesive responsibility |
| --- | --- | --- |
| Portable catalog | `extension.catalog`, `@extension-foundation/catalog`, `packages/catalog`; `foundation-component`, feature `catalog-resolution` | Immutable query/source/release/snapshot/checkpoint facts, deterministic route selection, bounded payload admission and exact release selection |
| Node catalog adapter | `extension.node-catalog`, `@extension-foundation/node-catalog`, `packages/node-catalog`; `integration-adapter`, feature `verified-catalog` | Official `tuf-js@6.0.3` reader, explicit bootstrap/cache binding, connected repository and strict-expiry signed-directory transport |

Both are proposed ordinary libraries, private `0.0.0`, on the existing
independent-replacement-or-release-lifecycle basis. The portable surface has no
Node, TUF, artifact-loader, GM or product dependency. The Node package depends on
the portable facts and the official verifier; TUF classes do not become portable
public types. The outer consumer binds the selected repository, digest and
publisher to artifact verification and its own current authority.

The bounded contract to review is schema 1, one digest-pinned release per
extension query, explicit immutable authority/namespace identities, distinct
public moderation outcomes, a version-plus-content-digest checkpoint and closed
refusals. It adds no SemVer solving or catalog search. The Host supplies an
approved bootstrap root, protected serialized cache, checkpoint persistence and
valid clock environment. Root thresholds are verified from trusted metadata,
not chosen by this library. Strict expiry includes the offline reader; schema
migration, grace, crash-atomic recovery and concurrent writers are not implied.

The catalog owner retains canonical PostgreSQL state, publication/signing,
custody, moderation and recovery policy. Products retain installation, grants
and effects; GM and LMU retain their existing operation owners. No service,
permission store, scheduler, SDK or new lifecycle/sandbox mechanism is proposed.

### Concrete package alternatives and remaining cost

| Option | Concrete result | Incremental P / T / D LOC | Engineer-days | U / N / C |
| --- | --- | --- | --- | --- |
| A: separate catalog and Node catalog, recommended | Two cohesive private packages with the strict connected/offline profile above; contribution-only consumers remain independent | 150–350 / 250–500 / 80–140 | 3–6 | 9 / 8 / 5 |
| B: catalog feature in core plus Node catalog | Reuse the admitted core boundary for portable catalog facts; add one Node package; widen core's purpose, exports and qualification subject | 130–320 / 250–480 / 70–130 | 3–6 | 7 / 8 / 4 |
| C: retain TEST-only catalog | Keep direct-digest artifact delivery and this source candidate; no supported catalog library | 0 / 0 / 20–60 | 0.5–1 | 5 / 8 within TEST scope / 2 |

P is changed handwritten production, admission and integration code; T is package
and installed-consumer qualification, reusing the current signed specimens; D
is admission/profile documentation after this packet. Moving existing candidate
lines is not new implementation. Estimates exclude generated scaffolds, locks,
service/KMS infrastructure, deployment, GM/LMU and real product integrations.
They assume one experienced engineer, existing tooling and focused review.
U is confidence in fitness, N expected reliability within the stated scope,
and C implementation/maintenance complexity, all out of ten; higher C is worse.
These are judgments, not measured availability. LOC/time confidence is medium.
Do not add alternatives or add these costs to the earlier pre-candidate routing
and trust estimates. C does not complete reusable catalog delivery.

A is recommended because catalog contracts and Node verification have distinct
consumers and dependency lifecycles from contributions and artifact evaluation.
Its strongest cost is two additional maintained release/admission boundaries.
B saves a boundary but couples unrelated consumers to core release and export
changes. Neither option may silently expand ADR-0016's exact package list.

### Ordinary implementation after the scoped choice

Use the existing `foundation.node-typescript-library-boundary@1` recipe and
`foundation.node-typescript-pnpm-esm@1` profile from the qualified Foundation
4.0.3 installation. The portable package uses
`extension-foundation-library-boundary` with `tsconfig.json`; the Node package
uses `extension-foundation-node-adapter` with `tsconfig.node-adapter.json`.
Generate genuine current plans through the existing scaffold route. This profile
needs no WASM asset recipe or new Foundation mechanism.

The scoped successor records only the selected exact packages/features and
strict trust/wire profile, preserving ADR-0016's private preparation, curated
root exports, source boundaries and authentic admission obligations. After that
decision, implement the owned surfaces, install actual packed archives in clean
Node 24/26 consumers, and replay useful, refusing and orderly-restart cases
through their public roots. Include all source/lock/toolchain/consumer/workflow
inputs in qualification. A separate successful producer step and authenticated
provider evidence must certify these packages' bytes; existing core/artifact
receipts cannot certify them. Retain topology, strict declarations, required CI
and independent protected-PR review.

At this proposal stage the material owner choice was A, B or continued TEST-only
C and the exact strict profile. ADR-0017 records the owner's selection of A;
routine corrections within that admitted profile need no repeated choice.
Deployment custody, quorum, expiry/grace and recovery targets
remain explicit owner policy under OD-002; they need not be globally selected to
admit this bounded reader. No public npm release, stable SPI, product Host or
production key topology is accepted by this document.

## Private artifact planner admission proposal, 2026-12-11

**Historical proposal, resolved by ADR-0017.** At this checkpoint the existing
PubGrub/WASM implementation had independently installed Node/Chromium
qualification and remained a TEST dependency under
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md),
which admits exactly two other packages. Moving its source is not a new solver
implementation and does not automatically admit its package or build profile.

The proposed additional boundary is package ID `extension.artifact-planner`,
package name `@extension-foundation/artifact-planner`, path
`packages/artifact-planner`, feature `artifact-planning`, ordinary-library,
private version `0.0.0`. Its admission basis is an independent replacement or
release lifecycle. It turns finite authenticated release metadata into an exact
artifact lock or an explicit bounded refusal. It owns no network, installation,
grants, artifact evaluation, GM composition or LMU operation.

Keep solver ranks and engine details private. The proposed root exposes an inert
`createArtifactPlanner(wasmBytes)` constructor, a planner operation, release
manifest decoding and the corresponding metadata/result types. Construction
explicitly compiles caller-supplied WASM bytes. A provisional policy identity
binds the lock semantics; unknown policy/version refuses rather than guessing
migration. This is not a stable extension SPI or a new universal SDK.

### Concrete build and admission alternatives

| Option | Concrete scope | Incremental P / T LOC | Engineer-days | Reliability / confidence / complexity |
| --- | --- | --- | --- | --- |
| A: exact package-local asset profile, recommended conditionally | Apply the unchanged official scaffold, then an explicitly admitted final manifest/build delta for this one package; preserve ordinary TypeScript package rules elsewhere | 80–200 runtime plus 100–220 build/admission; 150–300 tests | 3–6 | 8 / 8 / 6 |
| B: qualified upstream scaffold recipe successor | Add the necessary asset/build capability at the existing Foundation owner, qualify and adopt its release, then use it for this package | 200–450 upstream/integration; 250–500 tests, excluding existing solver | 4–8 | 8 / 7 / 7 |
| C: retain direct-digest delivery and TEST-only resolver | No admitted resolver package; preserve current exact artifact route and candidly leave dependency-planner delivery open | 0 runtime; 40–100 tests only if a newly exposed gap needs them | 0.5–1 | 8 within the narrower route / 5 / 2 |

These are engineering judgments, not measured availability. Option C does not
complete supported dependency planning. Option B has a separate tooling-owner
dependency; this assignment does not silently start that work. Option A is the
smallest bounded delivery if its exact local profile is accepted. Its strongest
counterexample is policy duplication: an overly general local recipe would
become a second scaffold system. Limit the delta to the one admitted package and
keep the actual official scaffold plan and digest unchanged.

For option A the exact profile retains root import/types and `files: [dist]`,
adds only the `./solver.wasm` asset export, and extends the official compiler
build with a reviewed TypeScript build entry. It uses locked Rust 1.92.0,
the WASM target and existing exact bundler/SemVer dependencies, copies necessary
source/license notices, and adds no install script or network fallback.
The WASM belongs to this Host dependency; it is not an executable companion
silently admitted by the Node plugin artifact loader.

The current official Foundation 4.0.3 recipe has no WASM build/export parameter.
Its actual TypeScript scaffold is retained as provenance; a local delta must not
be presented as output supported by that original recipe. Package-local
preparation must verify all existing admissions and the new exact effective
owner; deleting the admission directory or bypassing it is prohibited.

### Falsifying acceptance and remaining owner action

Prepare the exact contract/build candidate and review the complete package
profile before materialization. After the scoped owner decision, record its
successor without changing accepted ADR-0016, add the single catalog/ownership
entry and official scaffold, cover Rust/build/lock/asset inputs in source-bound
qualification, and extend topology only for the exact accepted asset profile.

Build one archive and execute that same archive in isolated Node and Chromium
consumers without producer sources. Check inert imports, strict declarations,
closed private exports, exact locks, incompatible/unsatisfiable metadata,
bounded refusal and owned Worker cleanup. The package receives its own genuine
successful producer step and authenticated evidence; existing core/artifact
receipts do not certify it. Only then may admission metadata refer to the
observed run. Preserve ordinary review, required checks and resulting-main proof.

The owner subsequently delegated this choice; ADR-0017 records selection of A
and its exact package/build profile. This historical packet retains the rejected
alternatives and original estimates. It does not reopen that choice, make the
old estimates remaining work, or grant acceptance to unrelated execution profiles.

**Earlier continuation, 2026-12-10:** the owner requested the remaining plan
after C6a. [EF #85](https://github.com/agent-teams-ai/extension-foundation/pull/85)
adds explicit point/operation/payload-contract admission to the existing
ordinary library. [Orchestrator #174](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/174)
prepares the accepted six-field summary semantics and two independently authored
contract consumers. The plan owns their current code/evidence and remaining
product authority, actual Host and stable-publication exits. Those product rows
are outside the current assignment; the private C6a gate is already closed. The product's accepted
ADR-0121 choices are reused without reopening them, and its proposed #172
provider/admission packet remains explicit. Public SPI acceptance still requires
the applicable owner successor and real product evidence.

## Accepted bounded package packet, 2026-11-26

The owner authorized implementation of workstream A, with all EF changes in
[PR #70](https://github.com/agent-teams-ai/extension-foundation/pull/70).
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
now accepts EF-A/C/V/P for its exact two provisional ordinary libraries:

- EF-A: private packages on the independent-release basis, with authentic
  installed-conformance proof still required for actual admission.
- EF-C: owner-defined identity and exact revision, synchronous trusted payload
  predicates, explicit unsupported-optional omissions and whole-candidate refusal.
- EF-V: authenticated GitHub repository/run/attempt/job/step evidence, bound to
  the complete selected source inputs and actual tested package bytes.
- EF-P: Linux x64 cooperative Node, pinned ORAS/Cosign executables, immutable
  OCI digest, direct trusted publisher key, one captured self-contained ESM
  bundle, inert assets and a current-authority typed evaluation boundary.

The library code and independent consumers are implemented. See the
[execution report](../research/packaged-foundation-qualification-2026-11-26.md)
for actual passes and remaining integration. Acceptance of this bounded packet
is distinct from a completed managed tooling rollout or a verified admission
receipt. It does not close production Host, stable SPI, durable installation,
cancellation, state migration or hostile-code questions below.

LMU retains invocation, affected-cohort publication, rollback and retirement.
Its outer Host may call `verify`, inspect the immutable facts and use
`evaluate` with its own current-authority predicate and export validator.
`verify` has bounded native commands but no cancellation signal; the Host must
await settlement before declaring verification custody released. Raw evaluated
exports do not become a substitute for LMU's invocation boundary.

## Coordinated implementation proposal, 2026-11-26

The owner requested substantial parallel plans for the module foundation before
broad product implementation. The [workstream A assignment](../architecture/plugin-delivery-plan.md#workstream-a-packaged-extension-foundation-2026-11-26)
owns EF E0–E3 and applicable package qualification; the
[LMU operation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/first-operation-implementation-plan.md)
owns workstream B. The external installed consumer in
[LMU #8](https://github.com/agent-teams-ai/live-module-updates/pull/8) is B's first
checkpoint, not the limit of the larger programme. This owner request expands
planning scope; the candidates below remain proposed until accepted at their
actual owners. It does not accept a public SPI, select all production policies
or authorize a second implementation of the shared operation.

### Proposed first contract packet

| Existing decision | Recommended bounded candidate | Evidence before dependent implementation |
| --- | --- | --- |
| EF-A | A package-specific fixture-first provisional admission successor, preserving the applicable ADR-0011 floor and stable-SPI gates | Identify exact retained ADR-0013/0015 clauses, actual package basis/owner, substantive behavior and authentic source/artifact/conformance lineage; preserve accepted ADR bytes |
| EF-C | Exact owner contract revision, trusted typed validation and explicit required/optional outcomes | Two different owner payloads; unknown required or invalid supported payload refuses; optional unsupported entry is an observable omission; no candidate execution during discovery |
| EF-V | Authenticated immutable provider evidence through the existing package-admission verifier interface | Bind stable repository ID, source, evidence bytes and actual conformance/run; unavailable or substituted evidence refuses, with no implicit offline fallback |
| EF-P | Trusted finite Node artifact-to-entry path, with explicit compatible target and current authority | Real OCI/ORAS/Cosign route, executable-closure binding and denied evaluation/effects; no isolation, durable installation or stream claim |

The existing three-option comparisons below remain the rationale and falsifiers
for EF-C/V/P. The TEST exact-revision matcher below is counterevidence against
inventing a more general negotiation engine now; it is not acceptance of the
production carrier or evidence of stable-SPI conformance. The two owner schemas
prove extensibility, not two independently authored SPI implementations.

Keep contribution identity/revision, GM capability identity/revision, package
version, artifact digest, installation identity, runtime generation and update
attempt distinct. Product semantics and payload validators retain their owners.
Do not encode product permission in a compatibility result or infer a supported
execution target from package installation.

### Shared-operation profile handoff

Executor B prepares and tests the existing LMU option A packet: cooperative
TypeScript requests with retained finite asynchronous work. Its conditional
recommendations are trusted execution, a coherent affected dependency cohort,
Host-owned canonical state with compatible reconstruction, useful next-request
adoption, bounded retention of admitted work, and return to old code as a new
authorized compatible transition. The exact Q1–Q7 meanings, rejection cases and
Host-loss/old-client limits stay in the owning profile packet; this paragraph
does not select product interruption, migration or offline recovery policy.

For pre-product fixture qualification, the test-Host owner may select and record
its own finite limits and independent expected outcomes. Such a fixture does not
accept a product's default or establish production profile eligibility. A claim
of supported library behavior still needs its applicable accepted contract and
real mechanism evidence. Resolve an actual owner-level disagreement only for
its dependent phase; continue independently assigned verifier, source, contract
or qualification work.

EF supplies verified artifact and compatibility facts to a consumer-owned outer
adapter. LMU owns the complete operation; existing authority, invocation,
resource and execution owners retain their mechanisms. A missing public
primitive receives a minimal reproduction and an owner-specific change proposal;
it is not filled with an imported/copied private kernel or an extra supervisor.

The paired Draft PR descriptions hold current coordination heads and plan-review
receipts. No status in this section closes EF-A/C/V/P, package admission, the
broader production-host work in issue #57 or the public-SPI publication gate.

## Scoped authoring profile, 2026-11-26

The owner authorized the modular authoring foundation after three review rounds
in the [shared implementation plan](https://github.com/agent-teams-ai/live-module-updates/blob/e47f192c955fd196280ad226eab8faef9a3b858f/docs/plans/module-authoring-implementation-plan.md).
The original local profile used a five-field exact-contract descriptor. That
representation is historical; [ADR-0021](../decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
and [ADR-0022](../decisions/0022-complete-point-binding-and-author-snapshot-semantics.md)
own the current schema-2 contribution path. The qualification
[entrypoint](../../tests/qualification/contribution-compatibility.ts) re-exports
`matchPointContributions` from the installed public Core package; it is not an
independent fixture admission algorithm. Its
[tests](../../tests/qualification/contribution-compatibility.test.ts) exercise
two different owner payload schemas through exact point/revision,
operation and data-contract/revision bindings.

The current envelope contains `schemaVersion: 2`, `id`, `extensionPoint`,
`contract`, `operation`, `required` and `payload`. The Host supplies synchronous
typed payload predicates independently of artifact metadata. Required unsupported
bindings refuse; unsupported optional bindings may be omitted under the Core
compatibility rules. Invalid supported payloads and forbidden operations refuse
the whole candidate. These tests qualify the installed API in a bounded TEST
profile, not a production Host or stable public SPI.

The selected profile captures the complete trusted contract table before calling
validators and returns detached, deeply frozen data in declaration order. The
same frozen payload that passed its owner's predicate is selected; later caller
mutation cannot change the result. Selection is not a grant, installation,
invocation or live compatibility promise. Trusted validator side effects and
hostile JavaScript objects are outside this inert-data qualification.

The [delivery evidence](../architecture/plugin-delivery-plan.md#scoped-authoring-qualification-2026-11-26)
connects this profile to the existing EF-local packed consumer and preserves its
actual receiver checks. The older category enum remains that TEST Host's policy;
it is not the neutral authoring vocabulary. LMU keeps its own semantic feature
ports and does not import or copy EF test internals. A future admitted EF adapter
may supply verified contribution facts to an LMU consumer; that runtime adapter
is not implemented here. E1, package materialization, artifact trust, production
Host requirements and the public-SPI evidence floor remain open at their owners.

## Implementation choices for the next slice, 2026-11-25

The owner requested detailed phases and implementation steps before work whose
contract or risk is unresolved, repeated critique, and continued progress on
independent assigned work. The [E0–E6 execution sequence](../architecture/plugin-delivery-plan.md#implementation-sequence-2026-11-25)
is the maintained work plan. This checkpoint records choices; merging it does
not accept an option, materialize a package or supersede an ADR.

The confirmed direction remains ordinary TypeScript first, independently usable
GM/EF cores, one shared LMU update operation, owner-defined typed contributions,
test-Host qualification before applications, and Browser/Desktop/untrusted
architecture targets. A closed universal contribution enum, arbitrary untyped
payloads, a second composition engine and consumer-copied update algorithms are
already rejected; they are not options in the following comparisons.

### Decision dependencies and work that remains available

| Question | Resolving owner and affected work | Evidence needed / work that continues |
| --- | --- | --- |
| EF-A: exact provisional production admission delta | EF architecture successor for E0/E1; applicable product Host/public SPI decisions stay separate | Name changed ADR-0015/retained ADR-0013 clauses, package basis, source/byte/conformance proof and preserved ADR-0011 floor. Source investigation, fixture contracts and verifier design continue; production code depending on changed admission waits for its accepted scope |
| EF-C: contribution compatibility contract | EF neutral envelope plus each extension-point owner; E2 | Two different typed owner contracts and required/optional rejecting examples. Artifact work with unchanged facts and independent Host investigations continue |
| EF-V: package-evidence verification route | Repository package-admission tooling; E1 | Real stable repository IDs, immutable bytes and authenticated source/conformance lineage. It does not decide runtime trust or product grants |
| EF-P: first complete artifact/Host qualification profile | Owning Host/profile decision; E3–E5 | Real effect/lifetime primitives and a bounded failure envelope. LMU routes Q1–Q7 to their owning decisions; no duplicate policy choice here |
| Missing durable owner primitives | Each actual state, authority, execution or custody owner; E4/E5 | Inventory public implementations, unsupported guarantees and incremental estimates. Neutral contract work does not claim those primitives are already available |
| Concrete Desktop/isolation/UI mechanism | Selected runtime, security or presentation owner; E6 | Native discriminating experiment and its supported target; other declared profiles remain independently deliverable |

EF-A is a required reconciliation of already confirmed foundation-first direction,
not a new vote on waiting for the first product. Draft the smallest successor
that names its actual package/profile and evidence basis; do not invent a broad
new exemption or silently accept it through this open-decision entry. Existing
independent implementation and production Host requirements remain scoped to
their actual claims.

### EF-C: compatibility for owner-defined contributions

The comparison covers neutral revision/compatibility handling only. Owners still
control payload meaning and typed validation. All options reject unknown required
contracts before evaluation and specify observable treatment of unsupported
optional contributions. P/T estimates are incremental parts of the core budget,
not additional totals. No option is selected.

| Ranked candidate | Benefit, limit and rejecting example | P / T LOC; engineer-days | U / N / C |
| --- | --- | --- | --- |
| 1. Exact supported contract revision for the first bounded profile | Small explicit agreement, with deliberate breaking upgrades; refuses a required revision outside the supported set. Reject if independent consumer needs prove a compatibility transition that exact agreement cannot express | P 400–800; T 600–1,200; 3–6 days | 8 / 8 / 4 |
| 2. Owner-authored explicit compatibility relation between revisions | Allows reviewed rolling compatibility without a universal schema interpreter; incorrect owner compatibility can admit unsafe behavior. Reject when cross-revision conformance contradicts the declared relation | P 700–1,300; T 1,000–1,800; 5–9 days | 7 / 8 / 6 |
| 3. Negotiation among multiple explicitly implemented contract versions | Supports independently upgraded Hosts with more mapping and conformance work; ambiguous preference or silent downgrade is unsafe. Reject if the chosen version or required capability differs between the two ends | P 1,000–1,800; T 1,400–2,400; 7–12 days | 6 / 8 / 7 |

Conditional recommendation: start with exact agreement if the representative
owner contracts can express the useful behavior; add a broader policy only when
the compatibility discriminator requires it. Choosing the exact envelope,
required/optional representation and policy remains an E0 owner decision, not an
implementation default inferred from this recommendation.

### EF-V: how package admission verifies evidence

The current CLI lacks an executable verifier for a nonempty catalog. Existing
checks already validate request and receipt shape; the missing work must retain
their binding rules. These are three retrieval/provenance investigations, not
three permission levels or substitutes for evidence. Estimate only a bounded
discriminator against the existing gate: P=0 production lines, T includes test
adapters/fixtures. The selected production adapter is estimated after the exact
provider/receipt contract and code-language scope are known.

| Ranked candidate | Benefit, limit and falsifiable discriminator | Investigation P / T; engineer-days | U / N / C |
| --- | --- | --- | --- |
| 1. Authenticated online retrieval of immutable provider evidence | Fits current GitHub evidence; depends on authorized provider availability. Same source/bytes must accept, repository aliases, changed source/run binding and unavailable evidence must refuse | P 0; T 300–700; 2–4 days | 8 / 8 / 5 |
| 2. Explicit authenticated offline evidence bundle | Supports repeatable offline checks only if its issuer/source/expiry policy is independently established; plain copied logs are insufficient. Tampered bytes, wrong repository ID or unverifiable provenance must refuse | P 0; T 500–900; 3–5 days | 6 / 8 / 7 |
| 3. Explicit per-record online or offline route with one verification contract | Supports both environments with greater closure and maintenance cost. No automatic fallback; a failed online record must not be accepted through a different implicit route | P 0; T 700–1,200; 4–7 days | 5 / 8 / 8 |

Conditional recommendation: investigate the current provider path first. Offline
operation needs a demonstrated consumer need and authenticated evidence contract;
it must not appear as a shortcut around an unavailable check. Stable repository
identity, actual byte hashes, selected admission basis and applicable independent
implementation proof are required whichever route is selected.

### EF-P: first qualification envelope

These alternatives rank what to prove first, not which confirmed target is
allowed to exist. The estimates cover discriminating test work over existing
mechanisms, with P=0 production lines. Durable installation/authority/custody
primitives and the production Host remain unpriced until their exact owners and
missing contracts are identified at E4; no option borrows the small adapter
allowance as a complete lifecycle budget.

| Ranked candidate | Useful first proof, limitation and rejecting example | Investigation P / T; engineer-days | U / N / C |
| --- | --- | --- | --- |
| 1. Trusted finite request contribution with known typed contracts | Reuses the current artifact-to-effect seam; proves no hostile containment or arbitrary stream continuity. Reject as the first envelope if the useful operation inherently outlives the finite receiver | P 0; T 400–900; 2–5 days | 8 / 8 / 5 |
| 2. Trusted asynchronous contribution with retained work | Exposes a realistic await/session boundary and same-operation retention; needs a qualified public lifetime path. Reject if nested/reentrant work can escape the selected generation or cleanup receipt | P 0; T 700–1,400; 4–8 days | 7 / 8 / 7 |
| 3. Selected isolated third-party contribution first | Exercises a confirmed future threat boundary immediately; requires real denied effects, resource bounds and termination evidence. Reject if the mechanism only supplies placement/transport or lacks the claimed physical stop | P 0; T 900–1,800; 6–12 days | 6 / 8 / 8 |

Conditional recommendation: use the finite trusted seam for the first complete
artifact/installation path while separately investigating the lifetime and
isolation boundaries that can change its ports. Choose the async envelope first
if useful behavior requires it. Do not infer an interruption policy or permission
to execute hostile code in-process. The shared operation's trust, update unit,
state continuity, adoption, admitted work, rollback and old-client policies stay
in the [LMU decision register](https://github.com/agent-teams-ai/live-module-updates/blob/6083e89ba7781b12571a102d273058052ad94148/docs/decisions/open-decisions.md).

All ranges assume one experienced engineer, existing prerequisites and focused
review; they exclude generated/vendored code, documentation, provider deployment
and native operating costs and are not calendar promises. U is confidence in
fitness, N expected reliability only within the explicitly declared scope, and
C implementation/maintenance complexity (higher is worse). These ordinal
judgments are not measured availability; equal N scores do not equate different
threat envelopes. Estimate confidence is 3/10. Keep alternatives and overlapping
core/integration totals separate rather than summing them, and revise them using the actual selected
mechanism before implementation.

Questions stay OPEN until their proper owner records acceptance. At every
handoff retain the pending choice, rejected alternatives, exact blocker and next
independent step. A blocked E4 primitive does not stop E2 contract examples or a
separately assigned native investigation; recording an option does not authorize
additional unrelated work.

## Current delivery route, 2026-11-24

The separate [Live Module Updates repository](https://github.com/agent-teams-ai/live-module-updates)
is available. Its [shared foundation plan](https://github.com/agent-teams-ai/live-module-updates/blob/fddfd82290a751e0890bce570bd3c4506743676d/docs/plans/foundation-delivery-plan.md)
and [headless plugin/UI design](https://github.com/agent-teams-ai/live-module-updates/blob/fddfd82290a751e0890bce570bd3c4506743676d/docs/architecture/headless-plugins-and-ui.md)
were published as proposals in [PR #1](https://github.com/agent-teams-ai/live-module-updates/pull/1).
The [EF Plugin Delivery Plan](../architecture/plugin-delivery-plan.md) retains
artifact/trust/installation and product host-adoption responsibilities here.
The actual first complete-operation consumer and its concrete contract are
still open. This route does not resolve the owner choices below, adopt a public
SPI, or make full live replacement a prerequisite for an already admitted
static application feature. Existing consumer pins and local gates still apply.

## Foundation-first owner clarification, 2026-11-24

The [organization ecosystem vision](https://github.com/agent-teams-ai/.github/blob/main/docs/architecture/ecosystem-vision.md) records the owner's direction: design the complete system and shared module/plugin foundation before main greenfield product implementation. Multiple real and planned consumers justify early library design; do not force every application to implement the same technical mechanism first.

Reconcile the retained product-first extraction/host triggers in ADR-0015 and issue [#57](https://github.com/agent-teams-ai/extension-foundation/issues/57) with that direction through an owning successor decision. Distinguish early design and separately admitted provisional 0.x implementation from stable public SPI publication and production host admission. Preserve ADR-0011 safety closure, independent implementations, executable conformance and actual consumer evidence for the claims they qualify. No accepted ADR bytes or public SPI gates are changed by this open-decision note.

The owner also wants extensibility rather than a closed list of plugin kinds. Tool, skill, UI, worker, state and similar examples must not become a closed universal enum. Evaluate a versioned, namespaced contribution contract with owner-defined schema/semantics and explicit compatibility and required/optional semantics. An arbitrary consumer-defined capability should be representable without changing neutral core logic; unknown required contracts fail closed. Each product still owns typed extension points, grants, effects, state and execution restrictions. Shared lifecycle algorithms are implemented once, not independently in each product.

Record the exact options in the existing plugin delivery plan and coordinate the common complete update operation with Live Module Updates. Treat restart-only, drain-and-replace, qualified live replacement and state migration as explicitly supported guarantees; migration is also a separate compatibility/custody obligation and need not be exclusive with the other update modes.

## Fixture-first and runtime-boundary clarification, 2026-11-24

The owner clarified that realistic capabilities, discriminating spikes and
independent test Hosts must qualify the foundation before applications are
ready. Do not select or implement a first product as an entry gate for this
design and fixture work. Multiple waiting applications are intended consumers;
their later adoption remains a separate useful-behavior and authority check.

Browser, Desktop and untrusted third-party plugins are confirmed architecture
targets. The remaining questions select concrete execution placement, shell,
broker/containment mechanism, interruption, state and continuity guarantees;
they do not reopen whether these targets matter. Prepare the narrow boundaries
now and retain a separate native evidence row for each support claim.
An ordinary trusted fixture need not implement every target to provide useful
bounded evidence.

Optional UI should reuse established interaction/component libraries behind
renderer and shell adapters. Headless styling freedom, reuse across frontend
frameworks, a portable business core and process/trust isolation are distinct.
No UI vendor, universal renderer, declarative language or new widget engine is
selected. The [fixture and UI evidence](../architecture/plugin-delivery-plan.md#fixture-and-ui-evidence-2026-11-24)
records source-backed distinctions and proposed qualification cases.

The exact retained admission delta is unchanged: ADR-0015 permits synthetic
fixtures to drive Get Modular 0.x, but does not grant equivalent production EF
Host/package or public-SPI admission. Fixture design and bounded qualification
can proceed now. Before production code relies on a changed EF admission basis,
record the owning successor and its exact scope. Keep ADR-0011 safety closure,
artifact/authority separation, applicable independent implementations and
executable conformance. Two Hosts using one artifact do not satisfy the
independent-SPI-implementation gate; test-Host evidence is not product adoption.
This note changes no accepted ADR, pin, production API or publication policy.

**Owner clarification, 2026-12-07:** defer product-specific plugin work and
real plugin releases until the reusable system is finished. Use the existing
[bounded experimental plugin continuation](../architecture/plugin-delivery-plan.md#first-useful-experimental-plugin-2026-12-07)
with its explicit fixture stop rule. Simulate consumer behavior, not the
shared mechanism being qualified. This supersedes any earlier suggestion to
begin the Sandbox Manifest Summary product implementation now; it does not
change its owner's accepted future profile or admission requirements.

## Decision Required

Production extension Host/runtime admission, public SPI publication, invocation
protocols and state-migration guarantees remain subject to the retained
ADR-0013 requirements as preserved by ADR-0015, or an explicitly accepted
successor for the selected scope. This is a production admission boundary;
it is not a requirement to wait for a product before designing and qualifying
representative foundation fixtures.

This open decision does not select or redefine neutral module identities,
declarations, dependency cardinalities, bindings, graph compilation, canonical
plans, or plan digests. Those semantics belong to the independent
[`get-modular`](https://github.com/agent-teams-ai/get-modular) repository and
its own decisions. OD-003 therefore does not block Get Modular `0.x` work that
passes Get Modular's local production gates.

The already approved guardrails are resolved by
[ADR-0014](../decisions/0014-product-local-module-authoring-composition-and-generation-guardrails.md).
They are not open alternatives here. This open decision cannot authorize a
Foundation package, production graph runtime, or public SPI by implication.

## Fixed Constraints

- ADR-0011's cumulative ownership, authority, identity, transaction,
  trust-tier, graph, lifecycle, and state safety floor remains fixed.
- ADR-0015 preserves ADR-0013's product-local feature, static Pure DI, and
  private-graph trigger rules while authorizing the independent Get Modular
  pre-1.0 composition repository.
- A public Extension Foundation SPI requires independently authored
  implementations, executable conformance, and a separate accepted publication
  decision. Get Modular adoption evidence alone does not authorize an extension
  SPI or production extension host.
- Product-specific SPIs remain in the consuming product. Foundation cannot
  import product domain or host-framework models.
- Public contracts cannot expose container, loader, configuration, graph
  library, or host-framework types.
- A built-in module is not a plugin artifact. Artifact installation,
  contribution authorization, graph activation, and runtime generation remain
  distinct.
- Every production host remains subject to the accepted production-host safety
  closure and its own authority and termination evidence.

## Owner-requested documentation audit and stack comparison, 2026-11-23

<!-- cspell:words Piral OpenComponents -->

The owner requests repeated review of all available module, plugin and live-update
documentation and evidence, preservation of omitted conclusions, and a structured
current entry point outside the research chronology. The
[system map](../architecture/live-extension-system-map.md) routes current
direction and ownership; the
[audit](../research/live-extension-documentation-audit-2026-11-23.md) records
the finite corpus, corrections, readiness rubric and independent rechecks.
Commit and immediately push useful checkpoints.

Explicitly classify Piral, Module Federation, Native Federation and OpenComponents:
which layer each supplies, how it intersects plugin lifecycle, whether a proposed
adapter would reuse it, and what is actually selected or qualified. Mention in
competitor research is not an adapter commitment. Compare complete ready stacks
against the same practical consumer scenario and identify useful differentiation
without assuming uniqueness. Assess vision, documentation and implementation-plan
readiness separately. The seven disputed questions below remain OPEN.

## Owner-requested Module Federation and unresolved alternatives, 2026-11-22

The owner requests another deeper, parallel investigation of Module Federation,
live module delivery and industry update mechanisms. Update research with
verified facts, concrete failure boundaries and architecture implications.
**Do not independently settle contested decisions.** Present a small prioritized
set of questions with two or three alternatives, the best-supported preference
and the remaining uncertainty at the end of the investigation.

The [Module Federation and update-boundaries study](../research/module-federation-update-boundaries-and-architecture-options-2026-11-22.md)
separates source facts, executed evidence, mandatory existing invariants,
recommendations and owner decisions. Sharing/isolation, update-unit granularity,
ordinary interruption, delivery/retention and state/reset policies remain open.
Preserve findings as useful checkpoints, commit and immediately push each one.
Prepare concrete architectural seams without claiming that all future
refactoring can be eliminated or introducing a speculative public SPI.

The current [owner decision matrix](../research/module-federation-update-boundaries-and-architecture-options-2026-11-22.md#owner-decision-matrix)
has seven unresolved questions. Q1–Q3 determine the first trust, update-group and
state-continuity boundary; Q4–Q7 determine product promises about visible adoption,
admitted work, rollback and old-client support. Each gives two or three options,
a conditional preference and evidence that could change it. **No owner answer
or default is recorded by this research.** The matrix does not reopen the accepted
TypeScript-first direction, complete reusable library operation, Get Modular
composition or canonical product-state ownership.

The complete operation belongs in one reusable library implementation. Product
authority/state primitives and existing lifecycle/resource custody keep their
owners; this is not a return to consumer-assembled orchestration. Ordinary
library qualification, production-host admission and a public extension SPI have
distinct applicable gates. Unsupported/private lifecycle integration remains an
explicit dependency rather than copied internal code.

## Owner-confirmed architecture and deeper qualification, 2026-11-22

The owner accepts the recommended starting architecture: a **TypeScript control
library with ordinary TypeScript plugins**, with Wasm/Extism and native Effect
as separate optional execution profiles. The reusable library supplies the
complete update operation: planning, switching, cleanup coordination and
observable outcomes. External consumers connect narrow authorization and state
primitives; they should not reconstruct that operation in each product.

The owner also requests materially deeper parallel research and qualification
than the last browser-recovery slice. Investigate interacting failure boundaries,
actual industry mechanisms, old-version and state retention, user-visible
changes, ready-made algorithms and libraries, and specific mistakes to avoid.
Keep findings and intermediate checkpoints committed and immediately pushed.
The [reliability study](../research/live-update-reliability-and-industry-evidence-2026-11-22.md)
records this next stage and its evidence coverage.

This confirms architecture direction, not a specific Wasm engine, production
executor, ordinary interruption default, migration policy or published SPI.
Accepted graph, product authority and canonical-state ownership remain in force.

## Owner-confirmed standalone library and continuous research, 2026-11-22

The owner confirms that the live-plugin work is a **standalone, reusable library
and separate repository**, potentially with substantial architecture and several
cohesive features. Do not keep treating the entire project as a small
product-local adapter. The earlier dated statement that the November 17 research
request did not authorize repository creation describes that earlier request;
this clarification establishes the separate-project delivery direction. Accepted
composition, product authority, state ownership and publication constraints
remain in force.

Follow the organization's current library-first quality and Feature Module
Standard requirements. Evaluate ordinary external consumers, strict dependency
direction, narrow ports and independent conformance. Reuse existing mechanisms
critically; neither a large framework by default nor artificially small code is
the target. Ordinary TypeScript and optional native Effect execution profiles
need explicit semantics; the application's Effect choice does not require all
library consumers to adopt Effect. An optional Wasm adapter remains part of the
architecture investigation.

Continuously preserve useful and harmful patterns, concrete failure examples,
primary sources, qualification gaps, state/old-version cleanup rules and live
user feedback. Commit useful intermediate checkpoints and immediately push each
commit. Research should proceed in parallel where the work is independent;
user-facing reports should be about one third more concise and omit obvious
explanations.

The [standalone blueprint](../research/standalone-live-plugin-library-blueprint-2026-11-22.md)
owns this follow-up research and its staged evidence. Repository provisioning,
module boundaries and bootstrap qualification must be reported as actual
outcomes. A separate repository does not itself publish a stable API, qualify a
production host or approve consumer adoption. Runtime selection, state migration
policy, ordinary-update defaults and final public contracts remain open.

## Owner-requested reuse-first design and granular updates, 2026-11-22

The owner confirms that the remembered ready-made plugin library is **Extism**.
Retain Extism and the other relevant runtimes/SDKs in the research inventory;
mark uncertain capabilities for deeper source inspection and qualification.
Audit plausible duplication above the Wasm engine as well: loading, composition,
execution, resource lifetime, update coordination, state and recovery. Put
actionable warnings beside their existing owners so later work does not recreate
an existing mechanism accidentally.

The owner's preferred direction to investigate is **ordinary TypeScript plugins
first, with optional WebAssembly through an adapter**. Design narrow feature
boundaries and explicit state/resource ownership now so a later language-neutral
implementation does not require an avoidable broad refactor. The owner questions
the need to implement the complete Wasm lane immediately; this request does not
adopt Extism, WIT, a public SPI or a new production runtime by implication.

Predictable granular live updates are a high-priority product goal: identify
which plugin components change, what state remains, which resources they own,
what active work experiences, and when a targeted restart is required. Investigate
industry mechanisms critically, including Flutter but not limited to it.
Preserving state is not evidence of compatible state, and a development reload
is not evidence of production retirement or rollback.

The [reuse-first study](../research/reuse-first-live-plugin-updates-2026-11-22.md)
records the authorized source review, disposable spikes, uncertainty register
and pushed checkpoints. Existing accepted owners and the controlled-restart
baseline remain in force. Ordinary-update defaults, grants, escalation,
supported state transitions and final runtime selection remain open.

## Owner-requested selectable updates and cross-language research, 2026-11-21

The owner asks to evaluate **multiple explicit update modes**, including an
agent optionally requesting interruption, a hard stop where supported, and
waiting until active plugin work reaches a safe completion boundary. This
direction applies to running backend and frontend applications. It narrows the earlier
binary interruption question into concrete capability, authority and policy
choices; it does not select one ordinary-update default.

The [completed research and bounded spikes](../research/live-update-policies-and-portable-runtimes-2026-11-21.md)
compare retaining old operations, closing admission and draining,
cooperative cancellation and forced isolated-executor termination. A supported
checkpoint or migration boundary is another candidate where a real feature
needs it. State the actual evidence available for each mode and execution
placement. An update request, cancellation request, observed stop, active new
version and completed cleanup are separate facts.

An agent may request a supported mode only within the consuming owner's grants.
Agent authorship and a plugin manifest cannot grant interruption authority.
The deadline and its next action must be explicit. An owner-selected policy may
authorize escalation in advance; an expired deadline must not silently select force,
claim successful drain or authorize retries of uncertain external effects.
The affected work, dependent operations and shared execution-unit scope also
need a declared contract. Existing emergency revocation and accepted deadlines
keep their authority.

The owner additionally asks whether TypeScript needs compilation or other
processing, how Wasm-based plugins compare with native JS/TS, and whether
cross-language execution should be foundational or an optional adapter.
Evaluate a TypeScript-first implementation with a portable SDK/contract path
alongside stronger language-neutral boundaries where useful. Host language,
guest language, artifact format and state compatibility are separate choices.
This research request does not select Wasm, a particular SDK or a host rewrite.

**Still open:** ordinary defaults, allowed agent policy, timeout escalation
grants, feature-specific safe boundaries, state migration and production
adapter selection. Disposable mode demonstrations do not make every mode
available in an existing production owner or supersede its accepted lifecycle.

## Owner-prioritized live application platform vision, 2026-11-18

**Confirmed high-priority product vision: a running application should be an
adaptable platform where users and agents can change substantive behavior.**
The owner explicitly wants this to shape the foundation of modules, plugins and
ordinary feature code now, so later development follows a coherent direction.
Live customization includes complex logic and workflows in both frontend and
backend; styling alone does not meet the goal.

The owner described the following intended user outcomes:

- Ask an agent to add or change behavior in a running frontend or backend,
  observe the result live and understand whether the change actually became
  active. The supported boundary may differ by feature and execution profile.
- Capture suitable authored changes as reusable plugins, with their required
  code, dependencies and configuration identified. Preserve installed choices
  and authored functionality across backend restart and frontend reload.
- Reuse and share those plugins in compatible projects. Installation and
  execution remain subject to the receiving product's own contracts and grants.
- List and manage installed and active functionality, choose supported versions,
  enable, disable or remove unwanted plugins, and manage eligible built-in
  features through explicit module boundaries.
- Build feature code with this evolution path from the start. New feature
  boundaries should state their supported replacement, restart or continuation
  mode and the owner of retained state/resources. Record a concrete constraint
  when a feature cannot yet support the desired live behavior.
- Give agents discoverable contracts and useful validation/diagnostics so they
  can make bounded, reviewable changes confidently. Agent authorship does not
  confer additional permission or ownership of trusted enforcement.
- Keep the system reliable while it evolves: preserve owned data, distinguish
  preparation from readiness and activation, account for outstanding work and
  resources, and expose a failed or incomplete transition honestly.

This vision includes more than one change mechanism: replacement for new calls,
retained old work, a supported component/container restart, and explicit state
continuation where qualified. It does not select one mechanism for every module
or promise arbitrary stack transplantation. Full-application-restart-only
behavior remains a baseline where declared, not sufficient evidence of the
intended live behavior for all categories.

### Built-in functionality and the trusted boundary

The goal is broad feature modularity, including eligible built-in functionality.
Keep a small, explicit trusted boundary for the product's invariants, authority,
canonical state and enforcement. Ordinary plugin management cannot replace those
invariants or grant itself new privileges. A feature's inability to be disabled
or replaced needs an owned reason; a built-in label alone should not become an
unexamined reason to couple ordinary features permanently.

The accepted identity distinction remains: a built-in module is not a plugin
artifact. Managing its enabled contribution does not make its code a published
artifact. Exporting or distributing suitable built-in behavior requires an
explicitly packaged artifact and the applicable admission path. Disabling a
feature, removing executable installation, retiring a generation and deleting
user-owned data remain different operations. Deletion of user data is never an
implicit side effect of plugin removal.

### Durable and portable evolution

Persist the facts the consuming owner needs to reconstruct the intended
functionality, with exact executable identity and state compatibility. A source
edit on disk, an installed package, a persisted target, a running instance and
an observed ready capability are different facts. A browser reload or backend
restart must reconcile them through the existing owner, not create another
competing catalog or active-head authority.

The [portable library direction below](#owner-requested-portable-library-direction-2026-11-17)
continues to apply: a demonstrated shared mechanism should be usable outside
Agent Teams from its first real delivery, while feature APIs and product policy
remain consumer-owned. Reuse Get Modular composition, existing qualified
lifecycle mechanisms and native resources before adding residual coordination.

The owner authorized deeper research and disposable spikes to make these
architecture choices concrete. The
[current investigation](../research/live-application-evolution-vision-and-executed-spikes-2026-11-18.md)
records source evidence and the exact scope of executed backend/browser probes.
Experiments do not select a production Host, publish a universal SPI, qualify
all consumers or supersede an accepted ADR. The prior controlled-restart
baseline remains as recorded below until its applicable successor is accepted.

**Ordinary-update defaults and escalation remain deliberately OPEN.** The
[November 21 clarification](#owner-requested-selectable-updates-and-cross-language-research-2026-11-21)
requests optional modes for evaluation. An experimental retention, restart or
cancellation profile does not select a universal product default. Emergency
revocation and previously accepted deadlines retain their existing authority.

## Owner-confirmed baseline, 2026-10-25

The owner selected **static composition with controlled restart** as the
baseline, with an **optional Temporal adapter for the same product-authorized
operation** where qualified infrastructure and durable coordination justify it.
The [validation record](../research/static-composition-and-controlled-restart-validation.md)
separates this confirmed direction, current PostgreSQL/Temporal authority,
executed scenarios and remaining production qualifications. This resolves the
baseline-versus-immediate-overlap question; it does not select a public SPI,
create a second Host authority, publish a package or qualify state migration.

## Owner-prioritized live plugin vision, 2026-11-14

**Confirmed product vision: live plugin evolution is a high priority.** The
owner wants plugins to be added, initialized, updated and replaced while the
application and agents continue operating, including changes authored or
requested by agents. The target spans plugin categories; it must shape new
boundaries now, with useful live behavior implemented early where practical.
Avoid coupling that would require an avoidable broad rewrite to introduce it.
This direction is stronger than treating live replacement as an incidental
future optimization.

The prior controlled-restart choice remains the confirmed delivery baseline,
not the ceiling of the product vision. An immutable composition per generation
can coexist with changing which generation accepts future work. This observation
does not select a production runtime or rewrite an accepted ADR. Any conflicting
accepted mechanism follows its explicit successor process.

The [current research](../research/live-plugin-evolution-vision-and-evidence-2026-11-14.md)
separates dynamic discovery, next-turn activation, live generation replacement,
isolated execution and migration of already running state. The goal is broad
live support; a promise of arbitrary instruction-level replacement, universal
state migration, zero interruption or immediate physical unload is not implied.
Each plugin category needs an honest supported update boundary and visible
limits. Do not impose irrelevant lifecycle hooks on pure contributions or call
a whole-application-restart-only implementation qualified live replacement.
A targeted plugin restart can keep the surrounding system live; its effect on
current plugin work still depends on the open interruption policy below.

Agent authorship grants no additional authority. Candidate code and requested
permissions pass the same consuming product's admission and runtime checks;
policy, canonical state and physical custody keep their existing owners.
The current Get Modular Effect integration is a relevant implementation option
to evaluate, not a newly selected dependency or automatic live-update runtime.

### Explicit owner TODO: interruption during ordinary updates

**Open policy details, now informed by the optional-mode direction above.**
The owner initially deferred whether an ordinary update may initiate
interruption. On November 21 the owner requested deeper evaluation of optional
agent-selected modes, including force and waiting for safe completion.
Choose supported capability boundaries, grants, defaults and escalation through
that owning decision; no earlier recommendation to pause, cancel, cut off or
migrate a session becomes a universal default. Research and compatible
preparation continue. Emergency revocation and already accepted deadlines keep
their authority.

## Owner-requested portable library direction, 2026-11-17

The owner asked to deepen the live-update research toward an independently
useful library or extension mechanism that other projects can use, without
coupling it to Agent Teams. Evaluate concrete implementations and alternatives
through Clean Architecture, SOLID, DRY and modular boundaries. This is a design
direction for the research and future shared work, not authorization to publish
a new package, create a repository or select an unresolved production runtime.

The [portable mechanism research](../research/portable-live-plugin-mechanisms-and-library-design-2026-11-17.md)
distinguishes the reusable update/lifetime mechanism from each consumer's tool,
UI, provider and business contracts. Ordinary consumers should not need Agent
Teams domain types, organization credentials, a catalog or its database schema
merely to use a qualified neutral mechanism. An EF artifact-admission consumer
still follows its accepted OCI, trust and authority profile; portability does
not introduce an implicit bypass.

Existing Get Modular composition and lifecycle ownership, native resource
primitives and fitting loaders/execution libraries must be subtracted before
designing residual shared coordination. One existing product owner may invoke
reusable code; that code must not become a second active-head, permission,
resource or operation authority. A separate package need not imply a separate
repository. The candidate package owner, public API and first real consumers
remain choices for the shared Host mechanics discussion below.

The all-category live vision remains intact. Qualification can proceed by
declared capability and runtime profiles without promising arbitrary stack
migration or identical cleanup semantics on every backend. The ordinary-update
interruption TODO above remains open. A library can make that policy explicit
without choosing it for the application.

The owner's further request is answered in the
[final implementation and architecture study](../research/live-plugin-evolution-final-research-and-architecture-2026-11-17.md).
It separates discovery freshness, actual executor version, retained resources,
shared-state compatibility and observed cleanup. Remote MCP version affinity
needs a server-supported contract; captured client metadata alone does not
establish it. These are research qualifications for the proposed boundary,
not new accepted defaults, a selected public API or package publication.

## Owner decision brief, 2026-11-06

**Corrected research status: no new option adopted.** The deeper
[authority review, industry comparison and strict source diagnostic](../research/plugin-choice-deepening-2026-11-06.md)
withdraw the earlier contained-provider-first recommendation and the incomplete
seal/wait/defer wording. Accepted ADR bodies remain unchanged. The owner-confirmed
static composition/controlled restart baseline above remains in force.

### Already accepted provider direction

[Agent Runtime ADR-0091][current-ar91] already selects the interactive
Claude/session slice, a runtime-owned type-only driver SPI, external provider
implementation and product-owned composition. It freezes contained-turn and
forbids widening the ordinary Codex profile for that slice. It was present at
`f990acc26e1b8071ae22d0b87a2ddd3672be8e2e`, the same source cited by the earlier
brief. The omission was in that research, not a new upstream change.

Therefore the owner does not need to choose the old `1A / 1B / 1C` shortlist to
continue this already admitted provider work. This correction resolves the
provider-direction question; it does not decide all future no-fork capabilities,
publish an EF SPI or qualify a hostile-plugin ecosystem. Product-specific
contracts remain with their consuming product, not EF or GM.

The ADR-named experimental B donor is present at the same source pin. Its
factory shape, handoff literal, capability/checkpoint boundary and failed-open
cleanup still need alignment with the canonical runtime contract. This is known
source to adapt, not a ready production artifact. The remaining concrete
investigation establishes the external delivery revision, independent packing
and real owning-consumer evidence.
An accessible legacy Desktop provider PR is a different authority; its observed
type mismatch with current AR is exploratory reuse evidence, not a supported
integration failure. The accepted ADR's contracts-package contingency still
requires actual packing evidence and retains runtime contract ownership.

### Ordinary update timing remains a dependent product policy

Existing shutdown seals are irreversible and can fence delegated preparation of
already accepted work. They are not a demonstrated reversible fresh-admission
pause. Permanent sealing plus indefinite deferral can keep a service unavailable
indefinitely. The earlier `2A` wording and `P0 / I150–350` allowance must not be
used as a complete current implementation plan.

The smallest candidate is safe candidate preparation while current service
remains active, deferring before shutdown until the actual owner can atomically
establish genuine quiescence and stop admission. Updates can starve under
continuous load or open sessions. A bounded reversible pause is a separate,
more complex contract. Maintenance grace followed by existing authorized
cutoff/close is another policy, with explicit interruption consequences and
no unconditional completion deadline under unknown physical/effect closure.

Interactive sessions make the distinction material: idle turn does not mean
closed session; existing close rejects undispatched queued inputs, remains
irreversible and retains cleanup debt. Explicit restore does not undo effects
or restore old callback authority. Do not adopt automatic session continuity
from a checkpoint API. Emergency revocation, containment and accepted deadlines
retain their existing policy.

Retirement eligibility follows the selected owner's physical, authority,
compatibility and recovery obligations. Durable `reconcile_required` truth
must remain owned and cannot authorize replay; it is not automatically proof
of live old custody. Current ordinary Codex disposal illustrates that
distinction, while interactive sessions retain ADR-0091's own close, queue,
handoff and restore rules. No blanket cross-profile restart permission follows.
Durable pending-update recovery and atomic admission are still unqualified
prerequisites, not promises established by a finite receiver experiment.

The [deeper comparison](../research/plugin-choice-deepening-2026-11-06.md#ordinary-update-policies-after-the-correction)
keeps these alternatives and their missing owner capabilities explicit.
Maintenance choice need not block the admitted source-contract and packaging
investigation. Research does not automatically select a pause or cancellation
policy on the owner's behalf.

### Cost, evidence and current authority

The [retained reports](../research/evidence/plugin-deepening-20261106.tar.gz)
include independent plan/result criticism, exact source ledgers, the eleven-line
strict TypeScript 7.0.2 diagnostic, original outputs and scoped cost/rating
analysis. Its setup control passed; both cross-contract directions were rejected
semantically. No packed integration, Host/provider runtime or new update
experiment was executed in this follow-up.

Earlier source, estimates and recommendations remain available in the
[historical brief at its exact commit][historical-brief] and
[earlier investigator bundle](../research/evidence/plugin-decisions-20261106.tar.gz).
They are unselected historical hypotheses, not current delivery quotes. New
supplemental ranges apply only to expressly bounded local mechanics with
unestablished prerequisites; complete product/session-delivery cost is unknown.
Scores describe judgments about named guarantees, not measured availability.

The [recovery audits](../research/evidence/plugin-deepening-recovery-20261106.tar.gz)
also preserve the identified B donor, the operation/custody distinction and the
known systemd v258 reload-timeout counterexample with its subsequent fix.
They correct supporting evidence without selecting a new update policy.

Orchestrator main `a34587b313e656eeb43d755b4a4f08c40dff2116` contains accepted
[ADR-0116][current-o116] and [ADR-0117][current-o117]. PostgreSQL and full native
Temporal for Fully Local remain selected; deployment qualification and optional
Temporal use for a plugin rollout remain separate. No workflow-engine vote is
reopened. Public EF SPI, actual host trust/placement, state migration and any
residual shared mechanism remain under the open choices below.

[current-ar91]: https://github.com/agent-teams-ai/agent-runtime/blob/main/docs/decisions/0091-interactive-agent-session-synthetic-vertical-slice.md
[historical-brief]: https://github.com/agent-teams-ai/extension-foundation/blob/99a5b9157ee5dfdfeb2a14ed99d559fb0135fb7d/docs/open-decisions/OD-003-module-runtime-and-public-spi-choices.md
[current-o116]: https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/decisions/0116-native-temporal-for-fully-local-durable-workflows.md
[current-o117]: https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/decisions/0117-reconcile-mandatory-module-composition.md

## Private C6a implementation and remaining admission, 2026-12-09

The owner-authorized private C6a qualification is complete through the existing
EF/GM/LMU mechanisms. [LMU #56](https://github.com/agent-teams-ai/live-module-updates/pull/56)
merged as `5c597441756e1530f321e1d4e9f85d2967133abb`; its resulting-main
native/packed/admission checks passed. [EF #84](https://github.com/agent-teams-ai/extension-foundation/pull/84)
owns the final documentation/delivery increment. Remaining public admission is
C6b, not unfinished C6a runtime work. No stable/public SPI, production Host,
arbitrary JavaScript isolation or new lifecycle/permission owner is accepted
by this result. ADR-0011/0015 and ADR-0016's provisional boundary are unchanged.

| Private choice | Closed selected-profile evidence | Continuing public/product boundary |
| --- | --- | --- |
| Contract/admission separation | Separate private contract/admission archives, generated schema predicate, independently compiled author and two owner payload semantics; complete EF CI and actual Node 26/24 package qualification passed at `c7add1a6` | Independent payloads or Hosts do not satisfy the public-SPI implementation floor |
| Resolver reuse | Actual PubGrub 0.4.0/Rust 1.92.0 WASM; one installed archive passed 61 handwritten cases and 104 engine calls in each of Node and Chromium, with actual Worker controls; that exact retained archive also passed the signed continuous PG journey | Production Host budgets, supported targets and public adoption retain their own qualification |
| Observe delivery | Shared finite FIFO/drop-newest queue policy, independent LMU roots, 11 composed cases, exact activation/authority checks and real authored callback/reconstruction evidence passed | Transient events; lost original native custody remains an explicit refusal/debt boundary |
| Four-operation signed lifecycle | Actual Add/Observe/Decorate/Replace exports and exact persisted lock passed useful A/rejected B/held A/useful B/disable/remove/restart at `9bc0ea48`; fresh resulting-main rerun passed | Direct Linux x64 Node/PostgreSQL 19 private profile; no new generic child RPC, uninstall or public Host protocol |

The [current delivery checkpoint](../architecture/plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09)
records exact source/run/artifact identities, completed successful successors
and historical failed attempts. The final source
[native run 48436638407](https://github.com/agent-teams-ai/live-module-updates/actions/runs/48436638407/job/148777078840)
passed 132 tests with zero skips; its complete PostgreSQL campaign has 53
passed rows and 11 expected rejecting controls. Both new continuous lifecycle
and invalid-output/no-fallback rows passed. This closes the original same-artifact
acceptance rather than replacing it with unrelated profile passes. The original
ten substantive plan-review rounds remain unchanged; later fixes are not extra
rounds, fabricated approvals or public milestones.

The finite planner preserves all desired roots and exact prior selections
outside explicit add/remove/replace/rebind changes. Peers require explicit
desired providers; a transitive lock entry is insufficient. Functional cycles
include required peer edges and refuse as unsupported selected profiles, not
as proof that the entire universe is unsatisfiable. Cached-suffix depth now
counts independently of lexical identity, with required/peer/exact-boundary
cases passing in both installed runtimes. Actual upstream `pubgrub::resolve`
owns search; no custom solver, installer or second GM graph is introduced.

The [direct journey](https://github.com/agent-teams-ai/live-module-updates/blob/9bc0ea48d8545a3d5a85263e56aa30fbefab3be6/tests/qualification/postgres-authority/installed-lifecycle-cases.ts)
stores the complete bounded canonical plan string inside the original PostgreSQL
installation description/CAS. Scope and expected install basis are bound at
acceptance; preparation and fresh-process bootstrap reproduce the description
and signed artifact without another solve or rewritten lock. Verified history
does not expand the prior-plus-incoming candidate window.

Cold metadata verification checks original owner lifetime plus the installation
CAS, because a disabled domain can legitimately be installing. Preparation,
evaluation and fresh invocation admission retain current serving authorization. The actual
signed probe accepted metadata with serving authority denied, then refused
preparation with zero evaluation; the completed native journey supplies the
broader integration proof.

Observe validation precedes Host-native preparation and repeats after awaits
before disclosure. The crash witness needs the original Campaign native owner
to survive; reconstruction creates a new epoch/registration without transient
replay. Observer deactivation, whole-Host shutdown and installation disable are
distinct actions. Ordinary disable closes fresh admission and drops queued data
while legitimately admitted read-only A and actual authored callback Promises
retain their original roots/native acquisitions. Removal refuses while held;
settlement releases original assets. Exact receipts, tombstones, sibling useful
work and user data survived restart. C6b keeps the public contract, independent
implementation, product and publication requirements.

## Public SPI decision register, refreshed 2026-12-09

This register separates decisions already constrained by accepted ADRs from
choices that still need an explicit owner decision. The recommended defaults
below are proposals for the next decision packet, not silently accepted API.

| Topic | Already fixed / excluded | Still open | Recommended first-profile direction |
| --- | --- | --- | --- |
| Contribution vocabulary | Owner-defined typed contributions; no closed category enum, untyped payload bag or universal PluginContext | Exact envelope schema, namespace syntax, identity fields, payload schema ownership | Namespaced stable contract ID + explicit revision + typed owner payload; keep the envelope small |
| Configure / Add | Configure + Add is the first authoring qualification; discovery is inert | Exact public types, cardinality, ordering, merge/conflict semantics and diagnostics | Configure is inert metadata/config; Add is an explicit contribution to a Host-owned extension point; deterministic ordering and conflict rejection |
| Other extension operations | Arbitrary monkey-patching/private inheritance rejected; owner-defined operation semantics and Host authority remain mandatory | Exact Observe delivery profile, Decorate continuation/short-circuit rules, Replace selection/cardinality and per-point support | Include all four operations in the first contract vocabulary; qualify each separately and let each extension point opt into a supported subset |
| Identity | Artifact digest, contract, installation and generation are distinct; mutable tags are not executable identity | Canonical syntax and scope rules for publisher, artifact, contribution, provider and installation IDs | Namespaced opaque IDs; immutable digest for executable bytes; generation owned by lifecycle/Host |
| Compatibility | Required unsupported contracts fail closed; optional absence differs from denial/failure | Exact revision/range grammar, compatibility matrix, unknown fields, deprecation and support windows | Exact positive integer contract revision initially; compatible revisions require an explicit owner list. Artifact SemVer, envelope schema version and contract revision remain separate |
| Dependencies | GM owns composition graph; EF must not compile a second module graph; no private imports, install-order winner or permission inheritance | Manifest syntax; range semantics; lock format; multi-version policy; precise optional/peer failure behavior | Distinguish artifact, peer capability, optional integration, bundle and extension relations; one version per plugin identity per Host scope; exact deterministic lock |
| Resolver | No second general solver is approved; the qualified private implementation calls actual upstream PubGrub | Public package/adoption, supported targets and production Host budgets | Reuse completed same-archive Node/Chromium and exact-lock continuous lifecycle evidence; qualify separately selected production adoption. Artifact selection remains separate from GM composition and installation |
| Invocation SPI | Host owns effects and authorization; no ambient global services | Operation envelope, typed errors, correlation/idempotency, streaming/cancellation and transport negotiation | Narrow typed calls first; define IPC framing only for a selected process/realm boundary |
| Grants | Manifest requests are not grants; receiver enforces actual authority | Grant vocabulary, grant revision, consent scope, expiry/revocation and audit receipt references | Product Host owns grants; capability-specific least privilege; no transitive grant inheritance |
| Runtime / isolation | Browser, Desktop and untrusted are architectural targets; signature/Worker/process alone is not containment | Which runtime profiles ship first; threat models, filesystem/network/IPC limits, resource quotas, stop semantics | Publish runtime-neutral contracts; claim support only per executed profile; trusted in-process and untrusted execution are separate trust classes |
| UI | Headless behavior is primary and optional UI is separate | UI contribution vocabulary, renderer interoperability, state/asset lifecycle and trust tiers | No universal UI DSL or renderer in first SPI; optional Host-rendered or separately qualified UI adapter |
| State / migration | Product canonical state stays product-owned; state custody is separately authorized; uninstall does not imply data deletion | Plugin-private schema/version, checkpoint, migration, rollback, export, retention and delete protocol | Keep plugin-private state separate from product state; no migration method in every plugin; require explicit owner adapter and custody authorization |
| Lifecycle / update | LMU owns shared A-to-B coordination; Host owns canonical authority/state; no second lifecycle engine | Exact ordinary update policy for in-flight work, restart-vs-drain-vs-live profile and compatibility of retained work | Expose profile capability and outcome, not a universal promise; select finite admitted-work profile first and keep emergency revocation separate |
| Publication | ADR-0011/0015 admission and independent conformance floor remain applicable | Exact public package/export surface, independent implementation participants and publication timing | Freeze spec and conformance suite before publication; two independently authored implementations, not two Hosts sharing one implementation |

### Decisions required before freezing the first public contract

These are public-freeze decisions, not prerequisites for already authorized
private foundation qualification. The plan now separates C6a (qualified private
contract candidate and useful installed reference) from C6b (stable/public
admission). Where ADR-0011/0015 requires product evidence or independently
authored SPI implementations, collect it in C6b or an explicitly admitted
successor; do not make a future product a circular prerequisite for C6a and do
not waive the public gate. Two differently wired Hosts using one implementation
prove only their stated consumer/runtime scope.

1. **Identity and version grammar:** approve stable ID syntax, contract revision
   rules and what compatibility claims are actually guaranteed.
2. **Four operation contracts:** approve inert Configure, descriptor schema,
   per-point Add/Observe/Decorate/Replace support, cardinality, ordering,
   conflict behavior and their distinct lifetime/authority semantics.
3. **Dependency relations:** approve the five distinct relation types and the
   bounded first-profile resolution semantics; explicitly defer multi-version
   installations unless a consumer proves the need.
4. **Invocation and errors:** approve the narrow typed operation boundary,
   error taxonomy and the exact point where the Host rechecks authorization.
5. **Runtime claim:** choose the first runtime/trust profile for executable
   conformance; do not turn a Node/Chromium fixture into universal Browser,
   Desktop or hostile-code isolation evidence.
6. **State and lifecycle:** approve which profile is promised for restart,
   disable, update and retained in-flight work; leave product-specific migration
   and custody authority with their owners.
7. **Publication admission:** identify independent implementers/consumers and
   the executable conformance gate required by ADR-0011/0015.

### Explicitly not decisions to solve in the first SPI

- A universal plugin manager, registry, permission store or dependency graph.
- A universal PluginContext/service locator or category enum.
- Arbitrary hot unload, arbitrary interruption, transparent state migration or
  cross-host atomic cutover.
- A universal UI schema/renderer or mandatory UI dependency for headless users.
- One binary guaranteed to execute unchanged in Node, Browser, Desktop and
  every untrusted sandbox.
- Multi-version side-by-side installation, general marketplace federation or
  fleet rollout without a demonstrated consumer and separate acceptance.

The full execution order, allowed paths, retained/remaining evidence, bounded
spikes, estimates and ten-pass review record live in
[Contract-first execution programme](../architecture/plugin-delivery-plan.md#contract-first-execution-programme-2026-12-09).
Historical open-choice text below remains preserved as decision history; this
register is the current navigation and status summary.

## Add / Observe / Decorate / Replace and dependency planner direction, 2026-12-09

The owner requests that all four extension operations be represented in the
first public contract design, rather than leaving Observe, Decorate and Replace
as undefined future concepts. The detailed proposed semantics and conformance
requirements are in
[Extension Operations, Dependency Resolution and Invocation](../architecture/extension-operations-and-dependency-resolution.md).

Recommended first contract model:

- **Add:** independent typed contributions with owner-defined cardinality,
  duplicate policy and explicit semantic ordering.
- **Observe:** read-only typed events; no veto, mutation, authorization or
  authoritative audit role. First implementation uses bounded asynchronous
  best-effort delivery for non-authoritative observation; durable receipts stay
  with the actual owner.
- **Decorate:** explicit wrapper around one named operation, with a typed
  `next` continuation bound to the same generation. At most one continuation
  call; no implicit retries. Short-circuiting is opt-in per owner contract.
- **Replace:** exactly one explicitly selected provider for an owner-defined
  slot. Replacement publishes a new generation; no monkey-patching, ranking
  winner or automatic code unload.

These operations are orthogonal and are not supported automatically by every
extension point. The owner defines the supported subset, cardinality, ordering,
failure attribution, authority and lifetime. The Host binds the selected
contributions before evaluation.

The first dependency planner should not become a package manager. Reuse the
accepted OCI/ORAS/Cosign route and catalog authority, npm `semver` for range
semantics, and a bounded deterministic resolver producing an immutable exact
artifact lock. Preserve artifact, peer capability, optional integration,
bundle and extension relationships as distinct relations. Do not duplicate
Get Modular's module graph or LMU's lifecycle coordinator. The greedy-failure
dependency diamond must be solved correctly if transitive ranges are promised.

The original reusable-resolver allowance was 250–600 production LOC and
500–1,000 test LOC; the conditional PubGrub-WASM alternative was 450–810 and
900–1,600 respectively. They are overlapping planning bands, not current
remaining-work totals. The [implemented private checkpoint](../architecture/plugin-delivery-plan.md#current-private-implementation-and-qualification-2026-12-09)
now records completed `c7add1a6` same-archive Node/Chromium qualification,
the `9bc0ea48` signed continuous lifecycle and measured source counts: 130
Rust wrapper + 426 TypeScript implementation/types + 594 TypeScript
qualification/build nonblank lines. These are delivered TEST source counts,
not remaining implementation or production-platform cost. Public adoption and
product performance fit remain separate.
A custom TypeScript solver is not approved. Reconsider only after the actual
candidate demonstrates a concrete portability, footprint or licensing failure.

## Owner clarification: first SPI includes four extension operations, 2026-12-09

The owner requests that Add, Observe, Decorate and Replace are all represented
in the first contract model, informed by the existing research. The contract
must define all four distinctly; an extension point explicitly opts into its
supported subset. This is not a blanket claim that every Host/runtime profile
must implement all four on day one.

The proposed semantics are in
[Extension Operations, Dependency Resolution and Invocation](../architecture/extension-operations-and-dependency-resolution.md).
The first public vocabulary must define cardinality, ordering, conflicts,
failure attribution, generation binding and authority for each operation.
The first reference Host should qualify each operation with a discriminating
fixture, while production use remains explicitly admitted by the owner and
runtime profile. Do not regress to an Add-only public contract or represent
all four as arbitrary callbacks.

The owner also asks for a high-quality, extensible plugin dependency model
without creating a package-manager fork. Preserve the existing plan's
artifact/peer/optional/bundle/extension relation split and the rule against a
second dependency solver. Use npm `semver` for TypeScript-side range semantics. Yarn Core has been
source-inspected and disqualified for this requirement because it selects the
first candidate without backtracking. The private PubGrub-WASM implementation
now has installed Node/Worker evidence, a hosted full Node/Chromium step and a
separately executed signed OCI/Host join; finish their owning gates and the
same-artifact PostgreSQL journey. Use pnpm only as a behavior/reference benchmark, not as an
assumed reusable solver. The
current source-backed baseline is 250–600 production LOC and 500–1,000 test
LOC for metadata plus exact-lock adapter when a reusable resolver fits.
A custom solver is a separate, unapproved option, not hidden inside this
adapter estimate.

## Open Choices

### Public Extension SPI And Compatibility

If independent consumers justify publication, decide the exact extension
manifest, contribution descriptor, host invocation contract, compatibility
grammar, unknown-field and deprecation rules, version negotiation, publication
surface, and conformance evidence. The public extension SPI exposes only
Extension Foundation identity and protocol vocabulary. A product-owned adapter
may translate admitted contributions into Get Modular declarations and plans,
but this decision cannot prescribe or redefine that adapter's Get Modular API.

ADR-0011's conditional minimum publication floor still applies after an owning
product admits the applicable production-host profile: a real product slice,
stable ownership, two independently authored conforming implementations,
compatibility fixtures, negative tests, and an executable conformance suite.
Get Modular adoption or promotion evidence does not satisfy this publication
floor.

### Private Extension Host Runtime Implementation

After an owning product records the required trigger decision, choose whether a
private extension host uses minimal native mechanics or a qualified private
adapter around a commodity container or resource-management library. Get
Modular may supply an already compiled composition plan, but neither Get
Modular nor the selected tool can own product readiness, routing,
authorization, fencing, durable recovery, state custody, or isolation. Reject
a candidate that requires a second overlapping lifecycle state machine.

The decision must define deterministic diagnostics, lifecycle traces, health
gates, handover order, bounded drain or cancellation, recovery, candidate
cleanup, and restart-required behavior. It must remain compatible with
ADR-0014's distinct plan-content, candidate-generation, and active-head
identities.

### Owner Discussion TODO: Shared Host Mechanics

TODO: discuss the shared implementation boundary with the product owner before
selecting the first cross-product Host mechanism. Keep this choice open while
the Agent Runtime Host architecture is being designed.

**Current scope of this TODO, 2026-11-23:** the owner has already confirmed the
standalone repository direction and a library implementing the complete update
operation. Those are not still awaiting selection. The remaining discussion
concerns exact public/internal contracts, first consumers and qualified profiles,
integration with existing lifecycle/custody owners and unresolved product policy.
The dated research proposals below must be read with that clarification.

Product ownership of authorization and lifecycle does not require a separate
copy of every technical implementation. Evaluate common protocol validation,
request correlation, cancellation transport and conformance fixtures first.
Consider shared mechanical grant or lifecycle checks only when the same
invariant is demonstrated across materially different uses. Product permission
decisions, canonical state and operational authority retain their accepted
owners. One product-authorized operation may use neutral reusable driver code;
shared implementation is not a second authority. It must not create an
independently advancing second coordinator, duplicate authoritative kernel or
canonical records, or a global registry.

The discussion should choose the first real uses, the common contract and its
owner, per-instance state and dependency direction, platform-specific adapters,
failure guarantees, conformance evidence and bounded implementation estimate.
Distinguish a narrow reusable contract or test kit from a general Host runtime.
Do not treat this TODO as approval of a package, public SPI, transport, storage
engine or production runtime, or as a new blocker for existing static modules.

The **2026-10-22 research follow-up** narrows this discussion:

- Preserve the already accepted independent `@get-modular/lifecycle-kernel`
  candidate and its release gates. Do not move, rename or reimplement it as an
  incidental part of choosing a Host adapter.
- Subtract fitting commodity task/pool/RPC mechanisms first. The
  [reuse analysis](../research/reusable-generation-mechanisms-and-ownership.md)
  and [executed adapter experiment](../research/worker-adapter-replacement-experiment.md)
  distinguish actual closure observations from a generic success result.
- Design a demonstrated shared concern as a purpose-neutral ordinary library
  from its first real consumer plus external conformance delivery. The later
  [November 22 confirmation](#owner-confirmed-standalone-library-and-continuous-research-2026-11-22)
  resolves the independent-repository direction for the complete live-update
  library. Package count, public contracts and admitted profiles remain open;
  existing independent mechanisms retain their owners.
- [Package admission](../architecture/overview.md#package-admission), stable
  public extension SPI publication and Orchestrator's production-adoption gate
  are separate claims with their own evidence. Do not demand the strongest gate
  for every ordinary-library experiment or treat weaker evidence as all gates.
- Evaluate [Temporal](../research/temporal-and-rollout-orchestration.md) as an
  optional scheduling adapter only for the admitted deployment, outside ordinary
  invocation. Selective [native implementation](../research/critical-components-and-language-boundaries.md)
  must improve a named boundary and retain its existing owner.

For an additional capability or a shared Host mechanism beyond the already
admitted AR ADR-0091 provider slice, the owner must identify its real uses and
availability, trust, deployment and replacement-lifetime promise. This does not
reopen that accepted interactive direction. The bounded trusted request cohort
remains a separate candidate; it does not qualify arbitrary streams, UI sessions,
exclusive resources, hostile plugins or state migration. Research does not
resolve this broader open decision.

### Production Hosts And Invocation Protocols

Decide trusted in-process resource adapters separately from isolated Worker,
process, WASM, Electron, and browser-realm hosts. For every admitted placement,
define framing, schema limits, authentication, negotiation, backpressure,
idempotency, timeouts, cancellation, terminal receipts, and stale-generation
fencing. No transport or host provides a universal security or physical-unload
claim.

Cross-target placement and distributed cutover remain product deployment
choices. An atomic active-head decision does not imply simultaneous observation
by every router or effect store.

### State Migration And Custody

Define plugin-private state compatibility, checkpoint, migration, rollback,
export, retention, deletion, and recovery protocols. Every operation remains
subject to the independent state-custody authorization and exact attachment
identity required by ADR-0011. Product migrations and canonical product state
do not move into Foundation.

## Owner-requested detailed design and project preparation (2026-11-23)

The owner requested deeper responsibility, pattern, technology and adapter
design, integrated with Get Modular, the plugin system and Engineering
Foundation. The library should serve ordinary open-source consumers and eligible
features across the owner's projects. The owner also authorized preparing and
creating a separate repository with a descriptive public name; the working name
is `live-module-updates`.

The [operation proposal](../architecture/live-module-update-operation.md) and
[validation record](../research/live-module-update-design-validation-2026-11-23.md)
carry this work. Record competitors' useful implementations, tradeoffs and
counterexamples; use bounded spikes where their result can change a choice.
Commit useful checkpoints and immediately push them. The request does not
accept a public API, select Q1-Q7 defaults or qualify every project/module for
live replacement. Repository creation, actual admission and production delivery
remain separately observable steps.

## Required Evidence

The maintained [plugin research reference](../research/plugin-system-research-reference.md)
collects industry evidence and counterexamples. The
[hot-reload proposal](../research/hot-reload-and-generation-replacement.md)
defines a bounded candidate qualification target, failure matrix, alternatives
and estimated scope. The [independent review record](../research/plugin-research-review-and-decision-record.md)
records corrections and preserves consumer adoption provenance. These are
research inputs to this open decision, not a resolving decision or authority to
implement a production Host. Exclusive resources, state migration and emergency
revocation require their own explicit guarantees.

A resolving decision must name the exact product trigger, owner, implementation
or public surface, applicable host placements, compatibility and migration
rules, negative cases, immutable evidence, and conformance results. Runtime,
host, public-SPI, and state-migration choices may be resolved separately; none
silently grants another.

## Owner-required plugin lifecycle and public-contract outcomes, 2026-11-27

The owner requires a modular plugin foundation whose long-term lifecycle,
portability and operating guarantees are competitive with the reviewed systems.
Use the [pinned research and counterexamples](https://github.com/agent-teams-ai/engineering-research/blob/e2a5f6c47e008f93094dc88ed39ea9618722f28d/docs/lessons/preimplementation-decisions.md#second-campaign-discriminate-the-remaining-design-decisions)
to refine the existing [delivery plan](../architecture/plugin-delivery-plan.md).
Full install, useful invocation, update with admitted old work, disable,
uninstall and restart recovery are required target outcomes. A finite packaged
artifact or restart-only fixture does not discharge the entire target.
This clarification does not expand its supported envelope, rewrite accepted
ADRs, publish a stable SPI or replace the separate product-adoption gates.
The [bounded package delivery in PR #70](https://github.com/agent-teams-ai/extension-foundation/blob/8c16e5dbf24d8a09d9f33fe7c3ee8f38bf74599c/docs/architecture/plugin-delivery-plan.md#workstream-a-execution-2026-11-26)
remains its own exact source and evidence; do not recreate those mechanisms.

### Complete installed-plugin acceptance

The E4-E6 planning milestones must collectively qualify one connected scenario
through the actual selected durable state, artifact, invocation and resource
owners, with independent effect observations. Separate stage successes are
insufficient for a full-cycle claim; these are dependencies of claims, not a
serial platform project.

| Stage | Required useful outcome and rejecting case |
| --- | --- |
| Install and enable | Bind immutable verified executable closure to installation and current grants. Reject known incompatible inert contract metadata, wrong scope or revoked evaluation admission before prohibited evaluation; the actual receiver separately enforces effect authority. |
| Use | Invoke the installed public capability and observe its actual useful effect; discovery, import or worker readiness alone is insufficient. |
| Update during work | Within the selected admitted-work budget, demonstrate useful fresh B work while permitted A work remains coherent through LMU's selected replacement profile; reject stale/revoked effects at the actual receiver and preserve unrelated installations. |
| Disable | Close new admission and apply the explicit existing-work policy; retain uncertain effects, original cleanup and artifact holds instead of inferring physical stop. |
| Uninstall | Remove routing only under current authority; preserve canonical user data and retained runtime/client assets, and apply the separately authorized private-state retention/deletion policy. |
| Restart and recover | Interrupt after acquisition, committed publication with lost reply, and pending retirement; reconcile original identities/receipts against the real store and receiver. Disabled/removed installations and obsolete grants cannot revive from cached metadata. |

At exhausted budgets, explicit refusal or deferred observation remains valid;
it must not be reported as useful B adoption.
The current finite evaluation profile makes no physical ESM-unload claim.
Export validation after import may follow top-level execution; retain its custody
and evaluation budget rather than claiming that no evaluation occurred.
For continuous delivery, the actual loader/realm owner must account for
cumulative evaluation attempts and captured bytes, including evaluation that
fails export validation. Bound admission before further evaluation; distinguish
retiring a logical generation from reclaiming its code. Use an explicitly
qualified restart/recyclable-realm profile rather than unbounded cache-busting.
LMU owns pin/drain, handover and retirement coordination; physical custody and
state migration stay with their existing owners. EF supplies verified facts,
not another lifecycle engine, canonical product store or universal supervisor.

### Trust, headless contracts and author ergonomics

Browser, Desktop and untrusted extensions remain required target profiles.
Select trust explicitly: an artifact signature, capability declaration,
same-process permission check or separate Worker does not prove containment.
An isolation claim requires real denied filesystem/network/privileged IPC
effects, resource limits and observed stop under its declared threat model.
Shared-trust modules may share a realm; business agents do not each require a
process. Protected product invariants and effect authority remain Host-owned.

Public extension contracts must identify versioned semantic capabilities,
required and optional contributions, bounded failure/diagnostic behavior and
compatibility across retained old/new work. Keep existing owner-defined payloads
and validators; do not replace them with a global service bag or category enum.
Stable SPI publication retains independent implementations and conformance;
two Hosts reusing one implementation prove a different reuse claim.

Qualify the author path with one useful external headless plugin through
independently wired Hosts and the applicable complete lifecycle. It must work
without optional renderer/shell packages or organization credentials; verify
public declarations and installed dependency closure. Optional UI uses the
[existing headless/UI design](https://github.com/agent-teams-ai/live-module-updates/blob/77a3ecc4ace12509961bd3ff43e80703b0303c40/docs/architecture/headless-plugins-and-ui.md):
current action authority, accessible interaction, stale-result rejection and
promised dirty-state/client-asset continuity require their own evidence.
Record time to first useful plugin, required glue, actionable refusal messages
and upgrade/recovery steps. A facade or preset is justified only by this
comparison; no new universal renderer, plugin DSL or duplicate SDK is selected.

## Owner-requested plugin dependency and non-fork extension model, 2026-11-30

**Status: open design choice.** The owner is considering npm-like dependencies
between independently authored plugins, richer dependency relationships, and
the ability for one plugin to extend or customize another without maintaining a
fork. The maintained [plugin delivery plan](../architecture/plugin-delivery-plan.md#plugin-dependency-and-non-fork-extension-composition--owner-discussion-2026-11-30)
contains the proposed relationship model, owner boundaries, first qualification
slice and estimates. This entry records the decision boundary; it does not
accept a manifest schema, public SPI, resolver, or production API.

### What is already decided

- Get Modular already owns the neutral module/capability graph semantics:
  explicit required, optional and ordered-many dependencies, provider bindings,
  deterministic graph validation, cycle rejection and immutable plans. See
  [Get Modular ADR-0001](https://github.com/agent-teams-ai/get-modular/blob/main/docs/decisions/0001-product-neutral-deterministic-module-composition.md)
  and [Extension Foundation ADR-0015](../decisions/0015-authorize-get-modular-semantic-extraction.md).
- Get Modular does not own plugin artifact identity, version resolution,
  catalog discovery, installation, grants, activation or product extension
  semantics. EF does not compile a second module graph. Product Hosts own
  extension-point contracts, effective provider selection, permissions,
  canonical state and runtime authority. LMU owns the shared replacement
  operation and affected-generation coordination.
- One artifact may contain several narrow contributions. A contribution is
  not automatically a new plugin or a new runtime module. Public extension
  points are owner-defined, typed and versioned; installation does not grant
  permissions.
- The owner-approved direction is composable, headless and progressively
  complex. No global service bag, ambient container lookup, direct import of
  private provider implementation, or install-order winner is acceptable.

### Proposed model to qualify

Keep artifact requirements, Host/peer capability requirements, optional
capability integrations, co-install bundles and extension relationships as
distinct relation types. In particular:

- a functional artifact requirement must resolve and verify the required
  immutable artifact closure;
- a peer/Host requirement means the Host or selected provider supplies a
  compatible contract, not that another runtime is bundled;
- an optional integration must have an explicit degraded behavior; absence
  does not authorize provider installation or turn a denied effect into absence;
- a bundle is an install-together convenience, not a functional dependency;
  bundle membership alone must not create removal or update cascades;
- an extension relationship targets a public extension point and declares
  whether it adds, decorates or replaces a supported slot.

Add remains the first broad contribution profile, but this does not defer the
contract model: Add, Observe, Decorate and Replace are all in the first
vocabulary. Each owner-defined extension point opts into its supported subset;
Decorate and Replace are opt-in behaviors with deterministic ordering,
cardinality and explicit Host selection. Do not promise arbitrary
monkey-patching, class inheritance from private code or mutable global
interception.

### Alternatives

| Option | Advantages | Risks / cost | Current recommendation |
| --- | --- | --- | --- |
| A. Required/optional/peer artifact dependencies plus owner-defined extension points | Familiar authoring, transitive composition and reuse without forks | Resolver, compatibility, uninstall and update closure need proof | Preferred target; qualify one narrow slice |
| B. Only bundle related plugins together | Very simple installation UX | Cannot express true functional requirements or independent extensions | Insufficient as the only model; retain bundles as a separate relation |
| C. Direct imports/monkey-patching of another plugin | Lowest initial authoring friction | Couples private implementation, breaks independent versioning and security; hidden load-order behavior | Reject |
| D. One universal plugin inheritance/composition framework | Broad theoretical flexibility | Duplicates GM, product extension points, lifecycle and DI; high compatibility burden | Reject |

### First decisions and proof

1. Prove one required dependency and one optional capability dependency.
2. Prove a plugin contributes to another plugin's public extension point
   without depending on private implementation classes.
3. Qualify Add, Observe, Decorate and Replace with separate discriminating
   fixtures in the first reference Host; each owner-defined extension point
   explicitly opts into its supported subset. Production use remains subject
   to the separate owner and runtime-profile admission gates.
4. Resolve exact artifact digests from author-declared compatibility ranges;
   reject cycles, incompatible transitive constraints and unsupported contract
   revisions before executable evaluation.
5. Prove permission non-inheritance, provider-update impact, required-dependent
   removal refusal, optional degradation and preservation of in-flight work.
6. Keep one selected version per plugin identity per Host installation scope
   for the first profile. Side-by-side versions require a separate isolation,
   identity and state proof.

The first implementation should reuse the existing GM graph, EF artifact
admission and LMU update fixtures. No second dependency solver or runtime
registry is authorized. The exact manifest field names, SemVer policy, bundle semantics and
multi-version support remain unresolved until the independent fixture results
and owner decisions are recorded. The earlier question of whether Decorate and
Replace belong in the first public contract was superseded by the owner
clarification dated 2026-12-09: all four operations are in the first contract
vocabulary and first reference-Host qualification; per-point support and
production admission remain explicit.

## Owner-requested package manager reuse and customization review, 2026-11-30

**Status: earlier recommendation.** See the owner-confirmed direction below
for the current scope and remaining choices. The
[115-round research corpus](https://github.com/agent-teams-ai/engineering-research/blob/d91d4a5c6061e27ab84be1fa5d394f9f4b7d9a03/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md)
adds 20 focused rounds on Backstage, npm/pnpm, OCI/ORAS, Cosign/TUF, SemVer,
Cargo, Bazel, OSGi, Eclipse p2, extension-point semantics, Module Federation,
SBOM/provenance and supply-chain governance.

### Recommended package-management decision

Do **not** build a bespoke package manager or registry.

- Preserve accepted [ADR-0002](../decisions/0002-oci-oras-and-cosign-distribution-baseline.md):
  OCI Distribution + ORAS, GHCR and Harbor, Cosign, immutable digests.
- Preserve accepted [ADR-0003](../decisions/0003-postgresql-canonical-catalog-state-and-signed-snapshots.md):
  PostgreSQL canonical catalog state, immutable signed snapshots, OCI stores bytes.
- Continue using pnpm/npm for source/build dependencies and published contract/SDK
  packages. Do not use npm Arborist or pnpm lockfiles as the runtime plugin lock.
- Reuse a maintained SemVer implementation, Cosign/SLSA provenance, CycloneDX
  or SPDX SBOMs, existing vulnerability scanners and dependency review.
- Evaluate TUF for catalog/update metadata freshness, rollback/freeze and
  delegated trust only where the concrete threat model requires it. TUF and
  Cosign solve complementary problems.
- Build only a bounded EF/Host dependency planner that emits a versioned lock
  of exact plugin identities, versions, publisher/source identities, contract
  revisions and OCI digests. It does not own blob transport, signatures,
  catalog canonical state, activation, grants or runtime lifecycle.
- A thin product CLI/API can provide search, inspect, add, update, remove, list,
  why, lock diff, verify and doctor. It is a facade over existing owners, not
  a second package-management service.

The package resolver should begin with one selected version per plugin identity
per Host scope, declared compatibility ranges resolved once to exact digests,
and fail-closed cycle/conflict/unsupported-contract diagnostics before code
evaluation. Do not use latest-wins, install-order selection, arbitrary OSGi
filters, or a general SAT solver before a real consumer proves the need.

### Recommended customization decision

Use **tiered, owner-governed extensibility**: broad composability through
explicit contracts, not arbitrary mutation. This is a refined hybrid direction,
not a first-party trust bypass.

| Tier | Operation | Initial policy |
| --- | --- | --- |
| Configure | Declarative configuration | Supported |
| Add | Typed contribution to an owner-published slot | First public customization operation |
| Observe | Read-only lifecycle/telemetry hook | First contract vocabulary; owner opt-in where useful; cannot suppress effects |
| Decorate | Typed transforming pipeline | First contract vocabulary; owner opt-in per point; typed continuation and explicit ordering/errors/cancellation |
| Replace | Owner-declared replaceable singleton | First contract vocabulary; owner opt-in per point; Host explicitly selects one |
| Custom UI | Arbitrary renderer contribution | Separate isolated UI profile |

Any publisher may use a public extension point subject to the same artifact,
compatibility, Host and capability policies. Trust tier selects execution
isolation and installation policy; it does not grant business permissions.
Internal/private extension points may be more specialized but remain explicitly
owned. Arbitrary monkey-patching, private implementation imports, a universal
mutable service bag and last-installed-wins remain rejected.

Backstage is a developer-portal platform with a useful plugin architecture,
not a neutral GM replacement. Its strongest transferable lessons are separate
public contract packages, small extension points, modules that extend through
those contracts, and additions-only APIs where uninstall removes the contribution.
Its one-target/same-backend module restriction is a Backstage-specific constraint,
not a universal rule for our product Hosts.

### First qualification and unresolved choices

Use one base plugin A, extension B, optional integration C and unrelated D.
Prove required/optional/peer/bundle semantics, public contract separation,
Add ordering/conflict behavior, version lock and cycle/conflict rejection, no
permission inheritance, update impact, required-dependent removal refusal and
unrelated plugin survival. Include separate discriminating Add, Observe,
Decorate and Replace fixtures in the first reference Host, plus the bundle-only
removal and optional-provider denial controls in the linked plan. Each
extension point opts into its supported subset; production use remains subject
to owner and runtime-profile admission.

The 2026-12-09 owner clarification settles the first contract vocabulary:
Add, Observe, Decorate and Replace are all represented now, while Configure +
Add remains the first broad authoring profile. This is no longer an open choice.

Remaining owner choices:

1. The first runtime lock is one version per plugin identity per Host scope
   (recommended) or explicitly supports side-by-side versions.
2. A compatibility range is resolved once to exact OCI digests (recommended);
   no runtime re-resolution.
3. TUF is a later threat-driven addition, not a prerequisite to start the first
   artifact/extension fixture.

This entry records the recommendation and work plan only. It does not amend
accepted ADRs, publish a manifest schema/SPI, change Get Modular APIs, or
authorize a production resolver before the applicable owner decision.

## Owner-confirmed contract-first authoring and ecosystem scale, 2026-11-30

The owner confirms the previous package-management reuse and tiered extension
direction, and requires separate packages for contracts and implementations
of independently consumable modules and plugins. Target scale is 10–100
million LOC across projects and a catalog of 10,000–100,000 plugins. This
is a long-term design envelope, not an installed/active count, throughput
guarantee or mandate to implement every future profile now.

Record the authoring standard and early safeguards in the maintained
[Plugin Delivery Plan](../architecture/plugin-delivery-plan.md#owner-confirmed-direction-and-scale-safeguards-2026-11-30).
The owner direction is settled; the specific public SPI/admission, version
support policy, artifact metadata, constraint solver and runtime remain
subject to existing accepted decisions and explicit scoped qualification.
Do not rewrite an immutable ADR/FMS or automatically migrate unrelated
modules. For the prior choices use one version per plugin ID per installation
scope, Configure + Add first and exact artifact lock as initial
recommendations; the broader direction does not approve arbitrary replacement,
unqualified side-by-side versions or a new generic package manager.

Before dependent public implementation, preserve independent semantic
contract identity/ownership, explicit package exports, implementation-free
contract dependency closure, public behavior/compatibility, state revision,
target artifact identity, profile and authority boundaries. A contract
package is not a second Host or a transport DTO in the domain layer.

The next decision packet must distinguish a bounded planner's supported
constraint set from general solving, conflict from unsupported/timeout,
metadata catalog size from installation size, and artifact selection from
authorization. Compare a reusable solver if a valid graph cannot be
handled by the bounded profile. If arbitrary transitive ranges are promised
by the first public profile, correct solving for them is required before
publication; do not defer that requirement as a scale optimization.
For concrete rejection/qualification order
and provisional scale probes use the linked plan, not another roadmap.
Owner-approved design direction does not prove implementation, release,
security isolation or capacity.

### Packaging question and maintained research priorities

The owner asked to compare separate packages with tree shaking and keep
research status, priority, outstanding evidence and timing structured.
The [delivery plan](../architecture/plugin-delivery-plan.md#contract-first-authoring-profile)
now records the recommendation and the limited executed package experiment.
Retain separate packages at genuinely independent public/module/plugin
boundaries; allow a cohesive internal same-release module to use explicit
subpath exports where no independent contract-only installation is needed and the
accepted local profile permits it. Do not infer a change to adopted GM CMS
rules or publish a weaker stable SPI. The [hosted packed comparison](https://github.com/agent-teams-ai/engineering-research/blob/a978e81682f1221af791b4b3f1177281facb6b8f/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#hosted-follow-up--pinned-ts7-pnpm-and-representative-bundler-s)
now passes ten synthetic cases on native TS7/pnpm/esbuild. Actual owner
package compatibility, product bundler and target profile evidence remain
open. The
[maintained PF evidence register](https://github.com/agent-teams-ai/engineering-research/blob/main/docs/studies/headless-plugin-and-module-architecture-2026-11-30.md#maintained-evidence-and-priority-register-2026-11-30)
routes first-contract, selected profile and conditional scale tests to their
existing owners; exact scope/qualification stays in the existing plans.

## Cross-owner coherence review, 2026-12-01

The owner requested another critical planning review before further
implementation. The
[delivery plan's coherence and authoring section](../architecture/plugin-delivery-plan.md#cross-owner-coherence-and-authoring-acceptance-2026-12-01)
records the proposed refinements without superseding accepted ADRs.

Keep ordinary authoring, artifact delivery, runtime placement/trust,
presentation and replacement as independent profile decisions. A selected
Host joins existing artifact, GM, extension-point and policy/state facts
at its actual operation boundary; it does not create a second graph compiler,
authority or canonical store. This leaves the exact published metadata/SPI,
compatibility window, allowed ordering/extension contracts, owner-local
publication basis and state/recovery profile open for their scoped decisions.
The existing [LMU competitive programme](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/competitive-extension-implementation-plan.md)
owns the joined authoring and operational evidence. Prove the useful external
author path and comparable behavior before claiming industry superiority.
No new runtime, universal SDK, governance change or implementation assignment
is adopted by this review.
