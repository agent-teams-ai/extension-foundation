---
id: architecture.feature-module-standard
type: architecture
status: accepted
owner: architecture
summary: Maps the pinned feature standard to five provisional Extension Foundation packages and their scoped deterministic checks.
related:
  - ADR-0015
  - ADR-0016
  - ADR-0017
  - OD-003
code_anchors:
  - enforcement: required
    pattern: architecture/feature-module-standard-profile.json
  - enforcement: required
    pattern: architecture/checks/feature-module-standard-profile.ts
---

# Feature Module Standard Profile

## Purpose

Extension Foundation applies the organization `agent-teams.feature-module-standard`
`v1.1` to its cataloged production source. The
[central authority](https://github.com/agent-teams-ai/.github/blob/f5653f5630057524a4ee44e50c16e138442a9b42/docs/architecture/feature-module-standard/v1.1.md)
remains the only definition of the shared standard. Its path is
`docs/architecture/feature-module-standard/v1.1.md`, Git blob
`bd949a9a670862fea851a7791fce772fdef3b4fc`, SHA-256
`cfa088ef7396139554fe5e3bcc839271b23299c6b60c569a3a7f1cd7c9f0bc6c`.

The platform packages `core` (features `contract`, `manifest`, `ui` and `ui-react`) and `host` (all
features) are also checked on disk by `@agent-teams/feature-module-standard`, listed
under `platformModules` in the machine-readable profile. A feature without role
directories holds only published types and descriptions, so the whole folder is the
`contracts` role. `contributions` stays on the earlier roles until its replacement
lands.

The machine-readable profile is
`architecture/feature-module-standard-profile.json`. Its `provisional-packages`
status names the original two ordinary libraries accepted in
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
and the three additions accepted in
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md).
Structural conformance is `scoped` to those identities, roles and features;
runtime conformance remains `not-claimed`. Passing this profile does not admit
a production Host, a stable public SPI or another package role.

## Boundaries

| Package | Catalog role | Owned feature | Inward boundary |
| --- | --- | --- | --- |
| `@extension-foundation/core` | `foundation-component` | `contributions` | Pure owner-contract matching; no Node, product, GM or adapter dependency |
| `@extension-foundation/node-artifact` | `integration-adapter` | `verified-artifact` | Pure manifest policy beneath Node transport, staging and captured evaluation |
| `@extension-foundation/catalog` | `foundation-component` | `catalog-resolution` | Pure authority routing and snapshot/release policy; no platform or verifier dependency |
| `@extension-foundation/node-catalog` | `integration-adapter` | `verified-catalog` | Explicit Node transport and official TUF verification depend on the portable catalog root |
| `@extension-foundation/artifact-planner` | `foundation-component` | `artifact-planning` | Portable artifact policy and caller-owned WASM instance; no Node, product, GM or LMU dependency |

The production root is `packages`, with one cataloged module per `packages/*`.
There are no application roots. `architecture`, `docs`, root `tests` and
`fixtures` remain development tooling, documentation and qualification evidence.
They are outside production FMS claims and remain governed by their existing
source and documentation checks. Production features cannot move into those
roots to evade admission.

The closed catalog, effective accepted owner and authenticated package-evidence
gate retain admission authority. Profile metadata alone cannot admit a package.
Changing the package list, owned features, roles, source dependencies or claimed
execution profile requires a coherent owner, implementation and evidence change.
The scoped successors in ADR-0016 and ADR-0017 preserve the applicable ADR-0011
and ADR-0015 obligations and do not transfer composition or update ownership
into EF. ADR-0016 remains the owner of the original pair; ADR-0017 extends only
the exact package set and preparation scope.

## Structure

| Abstract role | Local mapping |
| --- | --- |
| Production module | Cataloged `packages/*` with role and accepted owner |
| Source and feature | `src/features/<feature>/`, with a curated `index.ts` |
| Module entry and thin assembly | `src/index.ts`, exporting feature entrypoints |
| Feature implementation | Real value-level behavior reachable through its public entry |
| Feature tests | Executable `test/features/<feature>/*.{test,spec}.ts` tests through that entry |
| Application composition | Not present in this library repository |

The neutral contribution feature uses functions and owner-supplied predicates.
It needs no domain aggregate or empty application layer. The Node artifact adapter keeps
its manifest/contract kernel independent of native processes, filesystem and
execution. Its declared internal staging and evaluation boundaries carry only
their exact dependencies. A runtime capability admitted to the evaluation file
does not authorize arbitrary loading in another file or feature. The catalog's
portable routing and snapshot policy remain independent of its TUF adapter.
The planner's artifact calculation depends on its explicit WASM instance and
portable SemVer behavior, with no artifact loading or Host effect authority.

`src/index.ts` remains a curated package entrypoint. Four package export maps
expose only that public root; the planner also exposes the exact `./solver.wasm`
asset under ADR-0017. Its `tooling/build.ts` belongs to one governed development
boundary and builds the package-owned locked Rust source. The exact package
envelope and authenticated source inventory include this tooling, Rust inputs
and licenses. Strict compiler coverage includes the Node build entry separately
from the portable package source; installed Node and Chromium campaigns execute
the actual WASM asset. This is an exact local asset profile, not a general
permission for extra scripts, source roots or exports.

Foreign source and deep imports remain forbidden. No module-level helper
directory, universal registry or generic service bag is adopted. All six requirements in
`productionEvidence.obligations` remain part of the acceptance gate.

| Obligation | Required evidence for this scope |
| --- | --- |
| Valid feature per adopted role | All five real package features pass topology and the installed source analyzer; their packed public APIs execute useful consumer operations |
| Role-specific layer direction | Core, portable catalog and Node manifest kernel retain pure policy boundaries; planner rejects Node dependencies, and only declared outer adapters/tooling use native facilities |
| Cross-feature deep import rejection | Existing Foundation source analysis rejects non-public and undeclared boundary edges |
| Undeclared edge and cycle rejection | Existing Foundation diagnostics and the concrete package-boundary regression fixtures refuse those mutations |
| Empty layer rejection | Topology requires reachable executable behavior and feature-owned tests; the concrete declared internal layers must remain present |
| Owned module exception rejection | Catalog/accepted ownership is exact; unknown packages, features, roles or layer allowances refuse |

The profile declares no deviations from the pinned standard. Its local extensions select
TypeScript, closed-catalog owned features and a static library entrypoint.
Transport and Host lifecycle are not additional shared-standard requirements.

## Enforcement

`pnpm architecture:feature-module-profile` binds the reviewed authority, exact
package scope, mapping, documentation route, source roots and blocking command
paths. `pnpm architecture:feature-module-profile:test` preserves the positive
and rejecting profile fixtures and the independent dogfooding-model budgets.
`pnpm architecture:package-source:test` runs the installed analyzer against the
actual package sources and rejecting mutations; the profile binds that campaign
in the full architecture gate.
The profile and its regression tests remain in the full and fast architecture chains, and CI's `check` job
executes the blocking full gate.

`architecture:topology:check` owns package shape, ownership and genuine admission.
`architecture:source-dependencies:check` invokes the installed Foundation source
analyzer; this profile does not introduce another import parser. Strict package,
test and tooling projects cover the new maintained TypeScript. The installed
package campaigns compile ordinary external consumers against emitted
declarations and execute the public package exports. Native artifact evidence
names its actual Linux Node/OCI/direct-key profile separately. Catalog evidence
retains strict connected and offline expiry and Host-owned cache/clock limits;
planner evidence names its installed Node/Chromium asset and resource profile.
None establishes production custody, a catalog service or another runtime owner.

`architecture/checks/source-safety.mjs` remains a legacy analyzer. This change
makes a localized correction to recognize direct inert descriptor inspection,
needed to reject metadata accessors without calling them, and exposes parsed
import facts for the exact artifact evaluation boundary. Its other loader,
reflection and assertion-provenance refusals remain. The analyzer has a truthful
declaration contract, but its JavaScript implementation is not claimed as
strictly typechecked; new profile tooling and fixtures are TypeScript.

These gates cannot prevent a privileged author from editing policy, checker and
CI together. Existing protected review and independent semantic review remain
necessary. Structural checks, packed behavior, artifact trust, runtime-profile
qualification and product adoption are different claims.

## Operational implications

The original 2026-09-21 adoption review found no previous central FMS pin and
matched the v1 digest above. This delivery changes its concrete package scope;
it does not silently adopt another FMS version.

The retained Get Modular Consumer Module Standard review is pinned to
`2d0181928915e3f35de9a453d5548219a64a1ae6`, whole-document SHA-256
`d5bb71e5a700014f9f0a09b17d1f33d24b30b66c49b273c9fb65584672c51e4f`.
Neither package introduces a GM composition dependency or an Assembly Host.
A consumer-owned outer adapter may compose EF with GM and Live Module Updates;
its own accepted scope and qualification remain necessary.

Shared source classification and scaffolding remain Engineering
Foundation-owned. Repository adapters select exact applicability and admission
facts. A future role or target extends its real positive and rejecting evidence
before enlarging this profile.

## Retained Foundation 1.7.2 tooling migration evidence

The earlier official managed Docs Protocol upgrade through published adapter 0.3.2
applied cohort `docs-2026-10-03-stable31`. The consumer integration and managed
state bind these exact published coordinates:

| Package | Version |
| --- | --- |
| `@agent-teams/repository-mutation` | `0.2.2` |
| `@agent-teams/document-authoring` | `0.3.2` |
| `@agent-teams/docs-protocol` | `0.6.2` |
| `@agent-teams/docs-protocol-agent-teams` | `0.3.2` |
| `@agent-teams/engineering-foundation` | `1.7.2` |

The root manifest keeps Foundation, Docs Protocol and its adapter as exact
development dependencies. Document Authoring and Repository Mutation remain
transitive tooling dependencies. The registry lock binds the same versions and
integrities. The managed caller in `.github/workflows/docs-protocol.yml` invokes
the shared `agent-teams-ai/.github` Docs Protocol workflow at
`b30455e32cf5d54ade6d8301637701347e4ce57c`.

The installed public `agent-teams-node-test` execution event contract admits both
supported tooling runtimes: Node 24.22.1 or newer within Node 24, and Node 26.12.1
or newer within Node 26. The default is `.node-version` at 26.12.1, used by the
`check` job; `node-26-check` pins the same 26.12.1. Both run the strict frozen install,
locked peer validation and full `pnpm check` with the same exact dependencies.
Node 25 and Node 27 remain outside the supported policy.

These gates use the standard `agent-teams-docs` CLI. The exact managed adapter
0.3.2 consumer check and plan still require Node 24; managed integration runtime
qualification remains a separate shared-owner concern. Repository tooling
compatibility does not qualify that managed execution path.

`pnpm evidence:custody:test` runs the existing custody suite through that public
runner. Three exact identities in
`architecture/foundation/required-node-tests.json` protect external manifest
identity, clean-root capture, and Windows verifier-only behavior. The contract
admits only the existing OS-specific skips. The profile gate binds the entire
selected entry file list and requires this execution-backed test gate in both
architecture command chains.

The existing `tests/foundation-upgrade.test.mjs` regression exercises the public
installed runner with the inherited parent `NODE_TEST_CONTEXT`. It checks actual
completion and rejects omitted, skipped, unfinished and misidentified tests,
while admitting only exact OS exceptions. The shared nested-context
CLI fix for [Foundation issue 363](https://github.com/agent-teams-ai/engineering-foundation/issues/363)
was released in 1.7.2 through [PR 365](https://github.com/agent-teams-ai/engineering-foundation/pull/365).
The former 1.7.1 standalone disposable-run and failure receipts remain historical
evidence. Existing source-gate regressions cover unavailable inputs and forbidden
source explicitly governed beneath `dist`.

Delivery requires operators to retain full-gate results, independent review and
live consumer evidence for the final revision. OS-specific and canary
qualification require their own executed evidence.

At that retained checkpoint, all source-policy boundaries were development
boundaries. The empty catalog and pre-production guard left no typed production scope for
`quality.source-coverage` or its default unknown assertion bridge check.
The retained qualification TypeScript ran through `qualification:typecheck` as
TEST evidence. That migration introduced no bridge admission, SDK growth grant or production
qualification. The current five-package scope above separately requires its
applicable production coverage and typed routes.

The retained CMS delta review compares the digest-matching historical packet
with upstream snapshot `4b56072ec6ca269fb16e3fdf131d31423af804bd` and document
commit `9c722ceff4ede307d06d7a4b63fdebe615f54c53`. The current whole-document
digest is `33b41d5babf0a431c97e8e596a56e6ec1557ba1a0b26d39bf23e13d9a19e1fbd`.
The added optional dynamic Host lifecycle candidate is outside this consumer
scope. The reviewed CMS pin above remains unchanged.

The dated CMS sections below retain their original source and execution claims.
The [2026-12-26 successor](#cms-pin-migration-and-private-host-scope-2026-12-26)
selects the current pin; the older receipts remain tied to their original bytes.

## CMS review successor, 2026-12-20

The current upstream review candidate is Get Modular commit
[`276c5d68330c85a8217bea8ed3b2565c5915d5cc`](https://github.com/agent-teams-ai/get-modular/blob/276c5d68330c85a8217bea8ed3b2565c5915d5cc/docs/architecture/common-assembly.md#consumer-module-standard),
path `docs/architecture/common-assembly.md`, anchor `consumer-module-standard`,
complete-document SHA-256
`c54d74ee921f892c0982c7551402e4dcc9b17b5ec10e0d8e5ea191b8756df7e3`.
The [retained non-authoritative review packet](../research/evidence/cms-review-20261220.tar.gz)
contains the complete candidate, digest-matching historical document and current
`packages/lifecycle-kernel/README.md` (SHA-256
`666ceada72139a12f1b1de47a3160fd79ef3f1c7664a065cb04d5ea538bb30d4`).
This dated review succeeds the earlier delta assessment. The current Title TEST
composition selects this exact pin in `architecture/title-test-consumer-profile.json`; the earlier pin above remains historical
evidence for the unchanged production-library assessment. Accepted ADR bytes
remain unchanged. The scoped mapping below selects the new TEST contract.
The passive gate passed in the frozen-install snapshot-2 campaign; native
execution qualification remains separate.

The complete-document comparison against `2d018192` reviewed these changes:

| Upstream delta | Applicability and disposition |
| --- | --- |
| Descriptor-owned IDs/revisions, `declareModule`, `implement`, input entries, static groups and profile completion | Existing Review fixtures already use descriptors and entries. CHAIN must preserve one GM graph, immutable ordered `many()` rows, explicit absent optional rows and independently checked roots/providers. Artifact installation dependencies do not become runtime slot edges. |
| Resources, per-run inputs, instance lifetime and subscriber-owned observation | Ordinary Promise module cleanup belongs to module scopes; native Effect construction uses its own Scope. Existing Review native custody must retain acquired resources across calls and finalizers. No observation package or parallel cleanup owner is introduced by this review. |
| Conformance kit, provider oracle, namespace checks, module layout and size limits | Existing `assertReviewWiring` is a hand-authored three-row oracle, not proof of the current complete CMS conformance surface. The flat TEST fixture and co-located project declarations are classified as existing non-adopted qualification code; production FMS roots remain unchanged. |
| Complete contract unions/maps and contract package revision policy | Each new chain contract retains exact owner identity and revision. Separate descriptor bases must preserve disagreements; no local map framework or compatibility shim is justified. |
| Native Effect construction | Relevant to existing `@get-modular/effect` TEST composition. Promise `smoke`/`isolate` cannot be claimed as native Effect qualification. Preserve native errors, borrowed-input ownership and original finalizer evidence. |
| Optional dynamic lifecycle kernel and public-release admission | Reviewed, not newly adopted. Kernel bookkeeping does not grant plugin authority or prove physical release. LMU retains update orchestration; the TEST Host retains admission, authorization, resource custody and cleanup. No production dynamic scope is admitted. |
| Published FMS v1.1 and evolving upstream examples/adoption references | Informational for this unchanged FMS v1 production scope; this review does not adopt nested production features or another consumer's qualification. |

The narrow reusable option is the existing GM declaration, preparation and
conformance mechanism, owned by Get Modular. Consumer composition depends on its
public roots; EF artifact policy remains independent of GM. LMU owns complete
update operations, and the project-owned adapter maps verified artifact facts to
its literal declarations and effect authority. Reusing these boundaries adds
zero shared runtime LOC in this review. A local resolver, lifecycle manager or
new universal checker would duplicate existing ownership and is rejected.

The existing `pnpm qualification:artifact-packed:check` campaign compiles and
executes the independently installed composed Review TEST Host; it remains the
runtime evidence route, not a CMS adoption command. Production
`pnpm architecture:feature-module-profile` and its rejecting regression suite
continue to enforce the unchanged five-package FMS profile. Neither command is
renamed or represented as complete TEST CMS enforcement.

### Exact Title TEST scope

The new scope is only the passive Promise graph in
`fixtures/composed-review-consumer/chain-wasm-composition.ts`, with three literal
profiles: `test/wasm-title-external`, `test/wasm-title-with-builtin` and
`test/wasm-title-builtin`. The module list of each profile is static. Cached
preparations hold no call state; each run supplies separate Review, Heading and,
where selected, Third guest inputs. Guest invocations carry neither cleanup nor
grant authority. `wasm/base`, `wasm/rule`, `wasm/builtin`, `wasm/heading` and
`wasm/aggregate` are the finite implementation identities; role input declarations
are `wasm/review-guest`, `wasm/heading-guest` and `wasm/third-guest`.

| Local path | Classification and owner |
| --- | --- |
| `chain-wasm-composition.ts` | TEST outer composition adapter: descriptors, declarations, entries, explicit ordered rows, profile variants and independent qualification oracle |
| `chain-wasm-conformance.ts`, `qualification/title-cms.test.ts` | Passive CMS gate: supplied-API root smoke tests, module isolation, rule contract suite and rejecting graph/oracle cases |
| `chain-contract.ts`, `chain-wasm-source.ts` | TEST-only facades to the existing owner contracts and guest-source fixtures; no runtime registry |
| `chain-wasm-consumer.ts` | TEST artifact-to-composition/LMU adapter: verified selected bytes and live authority are supplied by their existing owners |
| `title-host.ts` | Feature-local personal-panel adapter with narrow owner ports, latest-result cancellation and authority rechecks; not an independently selected module |
| `title-host-journey.ts`, `title-host-lifecycle.ts`, `qualification/title-chain-consumer.ts` | TEST assertions and orchestration; the lifecycle journey uses the existing LMU owner and actual executor ports |
| Title facade in `project-host.ts` | Feature-local delegate to existing LMU bootstrap/custody; no second lifecycle owner |
| `chain-composition.ts`, `chain-consumer.ts` | Ancillary Node TEST probe, explicitly not adopted by this Wasm graph profile and not production evidence |

This is an exact TEST layout mapping: the composition and test assertions share
flat fixture files rather than production `features/*/composition` and mirrored
test roots. It is not a production layout exemption, a legacy grandfather list or
a directory-wide adoption. The unchanged production FMS profile still governs
all five packages. A new production capability cannot inherit this TEST mapping.
No Promise construction resources are acquired by these factories, so no module
resources scope or native Effect construction is selected for this graph. LMU
owns generation holds and update coordination; RUN owns each real native guest
and physical release. The existing native Effect Review/Quota fixtures retain
their separate evidence and are not qualified again here.

`assertTitleChainConformance()` in the composition fixture uses the public GM
`checkWiring` and `checkNamespaces` over each exact selected inventory, including
inputs. Its independent oracle pins capabilities/providers, roots and every
non-completed ordered row; expected values do not come from the plan. A valid
reversed-order graph must fail `conformance.wiring.mismatch`; wrong owner
namespace must fail `conformance.namespaces.violation`; the genuine reciprocal
graph must fail `graph.cycle` with zero factories. The installed
`qualification/title-chain-consumer.ts` calls this function before the actual
Wasm journey through `tests/qualification/artifact/chain-wasm-qualification.ts`.
The existing `pnpm qualification:artifact-packed:check` remains the native
campaign entrypoint. Its actual Title path must prove the external-only chain,
then the built-in rule, external omission, required-provider removal before
execution and an unaffected independent sibling. Source presence alone does not
prove those assertions ran.

`pnpm qualification:title-cms:check` compiles the exact passive test entry through
`tsconfig.title-cms.json` and runs its emitted Node test. Both `check` and
`check:fast` execute it. `assertTitleCmsConformance()` smoke-tests all three roots
with failure and abort at each module, isolates the rule entries and checks the
same owner contract against its fake, built-in and external rule implementations. The test
requires 11, 9 and 9 smoke attempts, six contract cases and the exact namespace,
ordered-row and cycle rejection codes. Harmless typed input fakes stand in for
native executors; this gate does not launch guests or prove physical cleanup.
The existing profile checker separately binds the TEST profile, exact reviewed
pin and retained evidence bytes, compatible development cohort, the real command
leaf and both command chains, and each governed source entrypoint. Its rejecting
tests refuse drifted pins/scope/evidence, missing/no-op commands and lost coverage.

The frozen-install snapshot-2 campaign passed the passive CMS test after all five
package builds and TypeScript checks. Its retained
[execution log](../research/evidence/title-cms-snapshot2-20261220.txt) has SHA-256
`a13fe3c4272ceb62efaac0e0b44e27961f1c5246938f2d96acd567841e39aefa`;
the [source manifest](../research/evidence/title-cms-snapshot2-20261220.json) has
SHA-256 `12d0918097abe76a678b560d306459ad5315670fcf9a2bd003f762ca9adeb96f`.
The campaign used base `a6be88304441131ad73fe8363c3a72dc90a323ab` and tracked
patch SHA-256 `bfa1ec6642d14b411ebf4b7b53facd2c9048457d60ca0155f102989a1c1c6ca4`.
Its `title-cms-snapshot2-20261220.txt` reports one passing Node test, including the six
contract cases. This executes the current TEST graph's smoke, isolation, contract,
namespace and wiring checks; it does not execute or qualify native guests.
The initial shared source-gate run rejected overlapping parent/child governed
roots. The correction keeps the parent fixture inventory and requires each of
the three exact scoped files to remain covered at a path-segment boundary, with
coverage by exactly one development boundary and its explicit entrypoint. Pin, scope and command
assertions stay unchanged.

Final integration retains the exact source snapshot, compatible GM/conformance
cohort, lock/package/archive digests and gate receipts together. The scoped passive
TEST adoption and native artifact campaign are distinct: only the latter can
establish native selection, execution, resource limits and physical cleanup.
A future production adoption additionally needs its own
accepted local decision, topology inventory and fast/full consumer gate rejecting
pin drift, missing/no-op commands, unknown boundaries and stale exceptions.
No current shared runtime semantics change, so no canonical GM guidance or
accepted ADR is rewritten by this scoped TEST mapping.

### Required/optional provider removal: bounded C6 TEST extension

The C6 fixture adds a meaningful composition boundary. It extends the same
reviewed CMS pin `276c5d68330c85a8217bea8ed3b2565c5915d5cc` and retained complete
document digest above; upstream guidance and the reviewed delta are unchanged.
`architecture/title-test-consumer-profile.json` lists the exact new scope:

| File in `fixtures/composed-review-consumer/qualification/` | Scoped role |
| --- | --- |
| `title-provider-removal-composition.ts` | Pure outer composition adapter: static distinct required/optional consumers, provider and neighbor entries, declared per-run inputs and explicit optional rows |
| `title-provider-removal-conformance.ts` | Passive supplied-Assembly smoke, isolation and independent binding/namespace rejection checks |
| `title-provider-removal.ts` | Existing TEST Host adapter: verified signed metadata, planner eligibility, actual native invocation and the existing LMU lifecycle owners |

The accepted successful TEST variants are
`test/provider-removal-required`, `test/provider-removal-optional-present`,
`test/provider-removal-optional-absent` and `test/provider-removal-neighbor`.
A missing required provider is a rejecting probe, not another successful profile.
Required and optional declarations have distinct implementation identities.
The neighbor profile is the shared parent composition: its three roots are the
neighbor and declared narrow invocation ports for both LMU domains. Construction
counters and retained root references distinguish unaffected parent roots from
the optional domain's replaced generation. The required domain is closed and
drained immediately after disable; an independent standalone counter is not
neighbor-isolation evidence.
Each runtime selection captures the actual planner canonical plan, selected
entries and exact point row in its candidate closure. Preparation chooses the
required/bound/absent graph from that captured row, never a generation label.
The existing project ports guard the selected descriptor, domain and current
basis before opening preparation; stale, foreign and mismatched probes must
leave preparation, reads and native calls unchanged.
Optional presence and absence are explicit binding rows; neither availability
nor authority is discovered through a registry. Native invocation and live Host
checks enter through declared narrow run inputs. The independent oracle pins
providers, roots and explicit rows against the exact declarations, including
input entries. The flat TEST layout mapping applies only to these listed files;
it neither adopts the whole fixture directory nor creates a production exception.

The narrow shared option is the existing GM Assembly and Conformance public
mechanism: static declarations and input records flow inward to owned factories,
while artifact admission, provider eligibility, invocation authority and physical
cleanup stay in the TEST Host/RUN owners. This requires no shared runtime LOC or
new resolver, lifecycle manager or stable SPI. Product policy stays outside GM;
no canonical standard example or immutable ADR needs rewriting. R6/R7 helpers
that call the existing Host factory remain feature-local TEST orchestration,
rather than additional graph nodes.
The synthetic installation-file helper has the same feature-local status. It
operates in a trusted, private, same-UID TEST root under the Host's flock and
rejects overlapping in-process writers. Inode checks diagnose existing custody
faults; they do not make Node's path-based unlink atomic against an uncooperative
same-UID writer. Partial installation failures roll back only inode-tracked
files created by that call; unknown custody retains debt. No crash during
installation or arbitrary-root filesystem guarantee follows from these controls.

The existing `qualification:title-cms:check` entrypoint executes the C6
conformance assertion through `qualification/title-cms.test.ts`, alongside the
original Title graph. Both fast and full gates retain that command. Its concrete
profile checker binds the added files and profile IDs and rejects their removal,
pin drift and missing/no-op command paths. The passive test uses harmless input
ports: the four profiles require 5/5/3/7 smoke attempts, four Provider contract cases,
module isolation and exact required-absence, optional-row, binding and namespace
refusals. Source presence or a successful profile check is not native C6 evidence.
The actual signed provider removal campaign remains in the full installed
artifact route after the history controls, with fresh selected metadata and the
actual runtime. The affected passive gate passed strict compilation and both Node tests on
Node 26.12.1; the [scoped receipt](../research/evidence/title-c6-cms-20261220.receipt.json)
retains its exact earlier source hashes, 5/5/3/3 standalone-neighbor attempts and
the uppercase-owner refusal; it does not qualify the newer shared parent shape.
C6 native acceptance remains pending its exact-source receipt; earlier Title
and snapshot-2 receipts do not qualify this newly added graph.

## CMS pin migration and private Host scope, 2026-12-26

At the initial boundary checkpoint, the reviewed CMS revision was
[`053f0577e363ffce7dfd0375d5aefe8824ab6ec5`](https://github.com/agent-teams-ai/get-modular/blob/053f0577e363ffce7dfd0375d5aefe8824ab6ec5/docs/architecture/common-assembly.md#consumer-module-standard),
complete-document SHA-256
`10ab5f59997da8163b24fdab534d73782ef3bfe0af6365f110f99ad1b8a2de4c`.
The 2026-12-26 migration selected that revision in both consumer profiles; its
packet and execution receipts remain historical evidence.
The [retained source review packet](../research/evidence/cms-review-20261226.tar.gz)
has SHA-256 `befa52bd076dce3a5aba3c2700a965213c55898ca7dcbf150147c368813cef14`.
It contains both complete standard revisions, the exact Git delta, the lifecycle
kernel README and a manifest of their hashes. These copies are non-authoritative
review evidence. The earlier packet and all execution receipts are preserved.

The complete-document delta from `276c5d68330c85a8217bea8ed3b2565c5915d5cc`
only bounds profile-completion diagnostics: distinct candidate snapshots share
an aggregate ceiling of 262144 provider references, including self-excluding
snapshots; repeated references to the same snapshot count once. Overflow returns
`assembly.prepare.limit` before Core or factories, with no partial unresolved
list. Explicit rows keep their existing carrier limits. The scoped Title graphs
remain far below that ceiling. This migration changes no package pins, factories,
GM behavior or accepted ADR bytes, and does not claim that the installed cohort
has newly executed an allocation-limit regression.

The lifecycle README is unchanged, SHA-256
`666ceada72139a12f1b1de47a3160fd79ef3f1c7664a065cb04d5ea538bb30d4`.
Its optional kernel remains an evaluated candidate rather than a new Host
dependency. LMU owns the live switch; Host owns permission, admission, durable
work, physical cleanup and recovery. Retention never grants a new call after
retirement. Static groups and passive Title construction need no kernel.
The reusable option remains GM's public composition/conformance mechanism and
LMU's existing update operation: zero shared runtime LOC. This change adds only
consumer policy checks; a shared manager or a second runtime would duplicate
those owners. No shared behavior changed, so canonical GM examples need no edit.

### Published 0.9 fixture cohort and ADR-0047 review

Both consumer profiles select exact revision
`f9b4a0e679505540c019cfe4a518c3af19698269`, complete-document SHA-256
`2fd49347b46b6b32c57cf3c04021c66116bbfd21311ef7491e38601918920317`.
The [retained review packet](../research/evidence/cms-review-f9b4a0e.tar.gz) compares
it with `a89136533ee2fbb3072dcb116efcf25f920ebe2e`. Both complete documents
have the same bytes. The [previous review](../research/evidence/cms-review-a891365.tar.gz)
records the ADR-0047 change, which adds scope preflight for resource-owning
ordinary Promise entries.

The fixture cohort uses the published Core/Assembly 0.9.0, Conformance 0.7.0,
the native Effect adapter 0.4.0 with Effect 4.2.2, Resources 0.3.0 and LMU 0.6.0.
Native Effect owns construction Scope, typed failure and interruption.
Title uses pure Promise entries with borrowed Host-owned inputs and the
explicit Title TEST Conformance/Resources peer selection. The Title packet
retains the published LMU archive, verifies its bytes and exact closed
installation, and checks the installed project declarations.

LMU owns the live operation. The fixture Host owns admission, authority,
physical cleanup and recovery. The optional lifecycle kernel is not selected.
Before admitting any resource-owning Promise entry, preserve its declared scope
requirement and validator through groups and `wrapEntry`, and exercise
`assembly.run.invalid-context` before all factories. These fixtures establish
the selected TEST profiles only.

### Host inventory and rejecting commands

[ADR-0024](../decisions/0024-shared-plugin-host-and-six-actions.md) supplies the
Host design; [ADR-0028](../decisions/0028-qualify-the-plugin-platform-on-fixtures-before-applications.md)
keeps real applications behind fixture qualification. The Host profile is
explicitly `fixture-only` and `qualified-test`, covers the Host and plugin-instance
roots, and lists each current feature and declaration path. `rights` contains
fixed domain policy and no independently selected entry. The profile does not
qualify a production Host, dynamic plugin execution or a public SPI.

`pnpm architecture:host-profile` checks the exact reviewed pin independently of
the Title pin, the retained packet bytes, cohort, roots, feature/declaration
inventory, namespace and module layout, and runs its rejecting tests. New and
removed declarations, new roots, unknown features, stale entries, unexpected
exception fields, premature adoption, missing/no-op command leaves and removed
fast/full architecture paths fail. `pnpm architecture:feature-module-profile`
continues to bind the exact Title TEST pin, evidence, source coverage and passive
command. Both architecture paths retain the Host gate; `check:fast` and `check`
retain `qualification:title-cms:check`. Existing root binding tests retain their
hand-authored expected rows. Inventory checks cannot detect a semantic boundary
hidden in an existing function; review remains necessary.

Both architecture paths require `qualification:host-native:check`: it builds the portable Core and
Host, then executes the independent binding oracle, both actual native root
smoke campaigns, all 26 current module isolates and running-resource partial-failure
controls. Missing/no-op commands, a removed gate path, missing native test files
and restored obsolete pending obligations fail. The same delivery must retain
published archive/lock digests and actual gate receipts; local candidate tests
alone do not complete adoption. The profile still qualifies only TEST fixtures.
Native Effect tests do not become Promise conformance evidence.
The older Title passive receipts remain historical; this pin migration and new
mutants require fresh Linux checks before acceptance. No new execution result,
platform qualification or physical cleanup result is claimed here.

### Current H work and the next composition seams

H4 changes durable delivery and shutdown within `actions` and `commands`.
Stop admission and subscriptions before draining, retain pending persistence and
report unfinished work by safe identity (`area`, `eventId`, `root`, `revision`,
`phase`) without payload. A bounded close wait never proves release or authorizes
a second listener invocation. Private persistence/lifetime helpers remain in the
existing feature; they are not graph nodes. H5 changes selection and coherent
action adoption within `commands` and `actions`, with protected-operation
permission checks still live. Neither correction adds a module boundary.
Their actual scenario evidence belongs to the respective implementation receipts.

For S7/S8, installations owns persisted installation identity and conditional
active/vacant slots; state-set/archive capabilities stay with that owner.
`running` retains generation lifetime and LMU adaptation. `commands` owns the
reviewed change operation. Planned `version-changes` and `newer-versions` own
step-7 orchestration and availability hints. Planned `connections` and
`place-choices`, and the plain-GM client surface, own step-8 attachment, choices
and projection. Those boundaries are not admitted by this inventory. Each must
supply its declaration/group, independent oracle, test mapping and actual
rejecting gate in the same delivery before being added. React adapters consume
the client contract; they do not create another state or update authority.
Parsers, status mappers and adoption helpers stay feature-local.

The shared example is installed A, reviewed B, a lost response, status from a
new connection, a late A action and remove/reinstall under the same key.
Installation incarnation, selected generation, operation, attempt and attachment
are distinct. S7 excludes stale writes atomically; S8 invalidates old attachments;
H3 retains the admitted root lifetime; D4 maps the sole LMU switch; I7 owns the
reviewed operation and unknown outcome. A connection never selects its actor,
and neither timeout nor an old revision number resolves an uncertain write.
The existing plugin-platform plans own these behaviors; this profile classifies
the seams and keeps their implementation and acceptance pending.

### S8 contract-only checkpoint

This narrow profile extension requires S8 source `460c14e`; it has no S7 source
prerequisite. Connections contains only
`packages/host/src/features/connections/contracts/messages.ts`; the client
surface is only `packages/host/src/client/contracts.ts`. Both are type-only and
pending V1 transport and V3 browser composition respectively. The connections
type probes live in `packages/host/test/features/connections/messages.types.ts`.
The view DTO extends existing commands contracts without a declaration or root.

The FMS platform inventory includes exactly the existing connections feature
root declared by `architecture/package-policy-catalog.json`, after commands.
At this S8 checkpoint its only production role is contracts; the mirrored type
test remains governed. The client facade is outside `src/features` and is not
another FMS feature. This aligns the profile with the declared source inventory
without adding runtime composition, a production Host claim or a fixture-wide
exception. The strict profile equality rejects both an omitted connections entry
and an additional feature without matching catalog provenance.

The exact path classification rejects additional source files and runtime
exports from either type-only surface. Disposable source mutants exercise those
refusals and a removed required source through the real source observer.
Native Effect remains the existing server execution model; no new acquisition,
graph or lifetime owner is added. The later browser implementation must follow
ADR-0024 section 6 with plain GM and its own conformance. This checkpoint admits
neither transport execution nor browser runtime; those boundary-specific
obligations remain pending. Test execution and installed qualification remain
separate evidence.

### Earlier boundary source revision review

The earlier boundary delivery selected exact upstream revision
[`a51f18dee264170b9e427aa85b4cacf5472b900f`](https://github.com/agent-teams-ai/get-modular/blob/a51f18dee264170b9e427aa85b4cacf5472b900f/docs/architecture/common-assembly.md#consumer-module-standard).
Its complete document bytes are identical to the reviewed `053f0577` document,
SHA-256 `10ab5f59997da8163b24fdab534d73782ef3bfe0af6365f110f99ad1b8a2de4c`.
The lifecycle README is also identical, SHA-256
`666ceada72139a12f1b1de47a3160fd79ef3f1c7664a065cb04d5ea538bb30d4`.
The [retained current source packet](../research/evidence/cms-review-current-20261226.tar.gz)
contains both complete documents, the README, an empty full-document delta and
its source manifest; packet SHA-256 is
`fd49ec06bae94c25a8330c20823c1e565698f7c37bb72ecb56a604cc5ce88611`.
Both Host and Title profiles bound that exact revision and packet. That updated
source identity without changing normative guidance, accepted ADRs, package
versions, execution models or earlier review conclusions. Earlier packets and
execution receipts remain intact and retain their original scope. No repeated
runtime qualification of the unchanged earlier delivery is claimed or required
by that source comparison; new boundaries still need their own rejecting and
positive consumer checks. The current published native phase selects the reviewed
`a891365` revision above and preserves this earlier packet unchanged. Its
`a51f18d` document bytes equal the `053f057` baseline retained in that review.

### Kit trial feature inventory

The separate K2b source line, retained in canonical checkpoint `8037287`,
declares `trial` after contracts in the Kit package-policy feature list. The FMS
platform profile records that exact existing source feature, without changing
its checker, exclusions, roles, runtime conformance status or package eligibility.
Negative probes reject both an omitted trial entry and an invented extra feature.
This is separate from the minimal S8 delivery, which adds no Kit trial scope.

Kit remains an ordinary program with static imports. Its trial adapter uses the
existing Host root in a disposable fixture; its profile classification remains
separate from production admission, isolation and publication. The Host CMS
outer adapter row and its simulation, network and clock restrictions stay intact.
Adding the FMS feature does not grant new trial authority or claim a runtime pass.

### Notes I8a source preparation

The application-facing Host/Area declarations and client/React declarations
remain independent of Effect, as ADR-0024 requires. Connection display policy
and view descriptions have sole plain-data leaves in their owning features;
public settings DTOs use the existing pure review contract. Native archive,
selection, state-set, version-change and switching ports remain private feature
contracts consumed by the existing native GM/Effect composition. They are not
root exports or a new public native subpath. No second Promise facade is added.
The built declaration traversal retains the exact public-root inventory, checks
client/React closure and rejects transitive or inline Effect imports. The
installed consumer also compiles Host/Area and client types without Effect.

The Notes renderer consumes the public client and React adapter; its form,
question, settings and place helpers are local presentation code within the
existing renderer boundary. The application owns the separate typed note-list
and notification snapshots. They share the authenticated attachment framing,
without adding page commands or another state or lifecycle owner. The source
inventory declares the renderer's explicit author-contract and application-data
dependencies. No reusable execution mechanism is extracted: the shared client
already owns subscriptions and calls, and native Effect remains the Host owner.

The Notes update action consumes the implemented reviewed `update` page port.
Only the original opaque review reference crosses submission; the application
retains its original operation before submission and reads status after reconnect
without replay. Requested permissions and missing optional capabilities do not
manufacture trust or grants. Selection, adoption and cleanup are displayed as
separate Host facts. The focused installed update journey remains unexecuted
until the combined producer, client table and sandboxed Linux profile pass.

Reviewed removal uses the same existing authenticated command boundary, with a
separate owner-issued removal reference and original operation. Notes defaults to
Keep and requires an explicit offered Delete choice. A canonical removal receipt
does not establish physical retirement or completion of data cleanup. The CLI
also separates review and submit; no legacy revision-based removal route remains.
The new renderer helper stays local to the existing Notes renderer boundary.

Reviewed rollback also consumes the actual authenticated page port. Its retained
artifact and previous data are selected by Host, with no page-supplied source,
digest or data plan. Notes requires an explicit offered keep-current-edits or
restore-before-update choice, warns about later edits and external effects, and
keeps the original operation for status after reconnect without resubmission.
The desktop-only ordinary-state addition is a real author/Kit-packed update
fixture; its offline journey removes the original source files before rollback.
This is test input, pending execution of the combined sandboxed profile.

Reuse remains an explicit choice of the existing reviewed install route. Notes
shows the retained version, absolute retention facts, data plan, transfer of
ordinary data/settings and clearing of the old settings namespace/tokens/grants before
the user selects Reuse kept data. The CLI default remains fresh and cannot
silently accept a reuse-only reference. The headless two-process fixture uses
real installed archives and observes the exact canonical current data set and
distinct installation identity, copied ordinary state under a new key, and the
exact source data set retained as the previous rollback anchor. It also checks
archive retirement, the old settings namespace,
cleared grants and the original operation; it does not qualify secret transfer
or runtime execution before the corresponding checks run.

Notes typechecking uses scoped projects rather than one ambient environment:
the application and ordinary tests use ES/Node, the Playwright controller project
uses ES/DOM/Node for its actual page callbacks, and the renderer uses ES/DOM with
no automatic Node types. Electron main and preload have separate entry projects;
Electron's own declarations require DOM types in those framework scopes. The
finite build tool has its own Node project. Positive type probes reject a Node
process/require global in the renderer and a document global in the Node project.
`pnpm --filter @ef-qualification/notes typecheck` executes every project with
library checking enabled; the installed desktop builder also checks its build,
main, preload and renderer projects before writing the application bundle.

The repository renderer's owned Hana source is checked against Notes' declared
consumer dependencies: the actual exported `@notes/app-contract` declaration and
TypeBox package types. These renderer-local resolution paths add no ambient types
or substitute contracts. Installed runtime views still resolve the real packages
from the installed application's captured source. The sandbox preload uses
TypeScript's CommonJS import assignment, preserving the emitted `.cjs` artifact
and Electron's supported `require("electron")` loader under verbatim module syntax.

Built-in entries are generated from the captured author files and the verified
packed manifest digest. Captured source mutation is rejected. Installed sandboxed
Electron, restart, multiple-window and renderer journeys remain pending the
actual common source and Linux execution; these source preparations do not admit
new Host composition or qualify the fixture runtime.

### Actual common Host scope checkpoint

Common source `5fac0846b009f8f7f21b4c989a064b958b3fc401` contains the delivered
connections, place-choices, root-lifetime, version-changes and newer-versions
declarations. The complete static FMS map was compared with the package-policy
catalog: Core and Kit already match, with the accepted contributions v1 scope
unchanged. The Host map lacked newer-versions and used a different final feature
order. It now records exactly the actual declared list in catalog order, without
adding the outer client facade as an FMS feature. The strict checker is unchanged.

Host and plugin-instance remain the two native Effect roots. Host now exposes
commands and connections. I8a selects existing connections; I7 changes existing
commands; D4 adapts existing running to LMU and adds no second switch. The ordinary
`composition/host.modules.ts` helper holds the same static production instances,
also used by the held nested TEST root; neither is another production root.
At this checkpoint version-changes and newer-versions have their own module
tests but are not in that production list, so their root wiring remains pending.

RootLifetime's required native contract is revision 4. Retirement completion is
enlisted before dispatch and observed through the original owner task. Actions
joins those acknowledgements before its root snapshot, without retrying work or
waiting active invocation and delivery leases. The bounded public close observer
does not cancel that task. The existing root tests reject revision 3 and exercise
queued retirement, observer cancellation, failure debt and delayed acknowledgement.
No new module, application retry loop or public Effect facade is introduced.

RootLifetime owns the existing count and borrows InstallationSession. The actual
installation and child proof remain required across nested calls; previous
provider revisions are rejected by the owner's lifetime revision tests. The
profile requires the delivered module/binding/revision/retirement tests and held
nested, reviewed install, connection root and live-update controls. File presence
is not execution evidence. Joined authority, cleanup and recovery still require
their actual results. No new session, lock or cleanup authority is admitted.

The fixed client uses its actual factory and projections with GM resources and
observation; it is not an Assembly graph. Its typed transport remains a port.
Actual source mutants reject graph files and Assembly/Core/Effect imports,
including subpaths. Messages and client contracts require complete type-only
export facts, rejecting runtime exports and unsupported re-exports. React borrows
the client and owns no graph. Earlier client graph evidence is historical.

The W3 fixture adapter also borrows the page's mount policy and style owner. Its
portal entries live with the mounted view and use the application's React root;
no second lifecycle owner is introduced. The React field transition, actual
installed integration and browser qualification remain pending.

The cleanup successor retains failed transport custody, reports safe failure
and retries through the same GM scope only on explicit close. At that checkpoint,
owner-approved bundle policy `5e2818e7` used a 14 KiB target and 16 KiB maximum
for the complete public export surface. On 2026-12-29 the owner removed the size
threshold; the test still reports gzip bytes and enforces its dependency and
completeness assertions. This does not relabel the earlier 12 KiB failure. Actual
bundle, lifecycle, browser and installed results remain with their owners.

### Latest unchanged standard source review

Before this boundary checkpoint, upstream exact revision
[`2adf2ea794cbdccede514798385fccce65a9fb45`](https://github.com/agent-teams-ai/get-modular/blob/2adf2ea794cbdccede514798385fccce65a9fb45/docs/architecture/common-assembly.md#consumer-module-standard)
was compared with the reviewed a51 revision. The complete CMS document remains
byte-identical, SHA-256 `10ab5f59997da8163b24fdab534d73782ef3bfe0af6365f110f99ad1b8a2de4c`,
and so does the lifecycle README, SHA-256
`666ceada72139a12f1b1de47a3160fd79ef3f1c7664a065cb04d5ea538bb30d4`.
The [retained source packet](../research/evidence/cms-review-2adf-20261226.tar.gz)
contains both full documents, the README, empty delta and manifest; its SHA-256 is
`e08a8e7c067e953f4ae7b79d5cf96b35fbea4cf237f1864bee14e6efa7a27a58`.
Both Host and Title select that exact revision and packet. Earlier review and
execution evidence remain unchanged. This source identity refresh adds no new
normative guidance, package version or execution claim and requires no repeated
runtime qualification of unchanged earlier bytes. Current boundary checks remain
required; accepted ADRs and existing receipts are not rewritten.

### Exact published canonical JSON leaf

The existing manifest facade exports `canonicalJson`, and the source policy
already declares `packages/core/src/features/manifest/canonical-json.ts` as an
entrypoint of its owner. The FMS profile records that one exact published leaf
under `publicSurfaces`; the layout adapter adds only that file to the feature's
public surface. It does not infer public files from every source-policy entry,
curate a directory or expose private siblings.

The leaf preserves the dependency-free runtime path of `core/run` required by
ADR-0024 section 10. Consumers do not import the full manifest facade, whose
other exports evaluate the schema implementation. The canonical implementation,
public API and source imports are unchanged. A real FMS source probe accepts
only the exact core leaf, rejects its private sibling and rejects the same
filename in another package. Profile mutation also rejects a widened surface.
Contracts-to-application and contracts-to-domain imports remain forbidden; this
published leaf mapping supplies no exception for those separate source defects.

### Existing trial byte evaluation edge

K2b source `12c98b024c2038867c6d1d38d051cea6888593f1` isolates the native
byte evaluation already present in the admitted disposable trial route. The
exact `packages/host/src/trial/load-bytes.ts` source boundary accepts captured
bytes and an incarnation identity, uses only `node:buffer`, and has the single
`dynamic` runtime-reference allowance. Its parent trial boundary declares that
edge but retains an empty runtime-reference allowance; no directory inherits it.
The leaf adds no filesystem path or dependency resolver and no new GM node.

This is the existing explicitly trusted cooperative project profile, not a new
trust admission or a claim of containment for unknown code. Integrity-checked
bytes do not grant permission. Host simulation, plan-only network behavior,
disposable state and publication eligibility are unchanged. The independent
node-artifact evaluator has a different ABI and evidence contract; no facts are
fabricated to route this Host archive through it.

The installed source-policy checker still rejects a dynamic import in the trial
sibling, filesystem access in the evaluator, and even the evaluator's buffer
builtin in the sibling. Archive fixture I/O stays in the existing owned package
test support without expanding test grants. Actual source and runtime results
remain separate qualification evidence.

## Related decisions

[ADR-0015](../decisions/0015-authorize-get-modular-semantic-extraction.md) preserves
the independent neutral cores and package admission boundary.
[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
owns the exact original pair of provisional packages.
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
adds only the portable catalog, strict Node catalog and artifact planner.
[OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md) keeps
the Host and public SPI choices open. This profile does not change those authorities.

### Exact platform facade roles

The package policy catalog records the browser client and React adapter as
exact file surfaces, separately from real `src/features` entries. Connections
is a composed feature; its type probes are development sources.
The closed `platformLayout` record lists source files, public entrypoints and
any separate development test role. It admits no directory grant, missing file,
unknown role, duplicate source ownership or library escape. Runtime source
analysis still runs on every admitted file. This is layout classification, not
module creation or promotion of the pending adoption status.

The same mechanism classifies the approved V3 fixed client factory and React
adapter when their exact sources join. They are fixed product surfaces, not
independently selected GM graphs. Native resources and observation retain their
existing ownership; server modules retain native Effect. This registry adds no
executor, runtime contract or lifetime owner. A shared runtime abstraction would
duplicate these owners; the reusable option here is the existing Foundation
source graph with a small repository policy adapter.

`pnpm architecture:package-policy:test` includes rejecting platform role controls.
`pnpm architecture:topology:check` observes the registered files and actual source
boundaries. The source gate independently enforces their exact import edges.
No execution receipt or successful qualification is claimed by this change.

### Disposable trial source ownership

The Kit delivery records the existing Host trial adapter separately from Host
features. Its parent boundary lists the twelve actual source files individually.
The verified-byte evaluator owns only `src/trial/load-bytes.ts`; neither root
contains the other. Foundation 4.4 rejects overlapping roots rather than choosing
the most specific root, so the earlier directory-plus-child policy was invalid
and its blocked negative runs were not evidence. Entry points remain the
reviewed public subset, independently of the complete owned file roster.

Only this existing explicit-consent trial route evaluates captured verified
bytes. The evaluator has one `node:buffer` import and one declared dynamic data
reference. Its topology guard checks the actual single base64 data expression;
other files, URL resolvers, additional imports and altered owners fail. The
source gate separately rejects dynamic evaluation in trial siblings and Node
filesystem access in the evaluator. This describes cooperative trusted local
code, with no claim of hostile-code containment or a new trust admission.

The Kit trial test may import the existing contracts test fixture through one
directed catalog edge; the reverse and unrelated fixture edges remain absent.
Fixture filesystem work stays in its already sanctioned test adapter. The
existing packaged source mutation suite retains both sibling refusals and the
evaluator filesystem refusal. Official Linux checks must validate the corrected
policy and its positive baseline before those negatives count as evidence.

### Fixed browser surfaces in package topology

The common Host delivery records the thirteen actual V3 client files and seven
React adapter files as exact platform surfaces. Their existing boundary IDs
remain `package.extension.host.client` and `package.extension.host.react`, each
with its own development test role under `test/features`. They are not catalog
features under `src/features`, independent GM graphs or new lifecycle owners.
The V3 factory uses native resources and observation; the React adapter borrows
that client. Server composition retains native Effect. Pending eligibility and
existing bundle, lifecycle and browser checks remain unchanged.

The closed `platformLayout` catalog names each source file and public entrypoint.
Policy roots must equal that reviewed roster, and the source analyzer still
visits every admitted runtime file. Directory grants, missing files, unknown
roles, duplicate ownership, altered test identities and production test scopes
are rejected. The actual commands test imports the existing version-changes
fixture through one named directed test edge; unrelated fixture edges remain
absent. The existing Foundation graph enforces the actual import permissions.

This is a repository policy adapter over Foundation source ownership, with no
shared runtime mechanism to extract and no replacement of accepted ADR bytes.
`pnpm architecture:package-policy:test` includes the role rejecting controls,
`pnpm tooling:typecheck` checks their TypeScript contracts, and
`pnpm architecture:topology:check` observes the complete registry against the
actual files and source boundaries. The source gate remains required. Official
Linux execution receipts are pending for this exact delivery.

### Public policy helper and private catalog siblings

The platform layout helper has its own exact-file development boundary,
`repository.platform-layout-policy`. Architecture checks and their policy tests
may import only that helper. The package policy catalog validator depends on
that helper through a directed edge; granting checks the entire private catalog
boundary was unnecessary and allowed the existing consumer deep-import mutant.
The corrected policy restores the original private catalog restriction.

The installed source checker controls use the same `package-artifacts.mjs`
consumer locus for a positive helper import and negative imports of both private
catalog siblings and production-to-test code. The original catalog mutant and
its expected boundary diagnostic remain unchanged. The separate FMS canonical
JSON leaf curation and its private sibling controls remain unchanged as well.
No adoption status, normative pin, accepted ADR or source fixture baseline is
replaced. Official Linux controls must confirm the corrected trust boundary.

### Historical standard review on 2026-12-27

The Host and Title TEST profiles at that review selected exact Get Modular source
[`f9b4a0e679505540c019cfe4a518c3af19698269`](https://github.com/agent-teams-ai/get-modular/blob/f9b4a0e679505540c019cfe4a518c3af19698269/docs/architecture/common-assembly.md#consumer-module-standard),
complete document SHA-256
`2fd49347b46b6b32c57cf3c04021c66116bbfd21311ef7491e38601918920317`.
This supersedes the earlier source identity paragraphs; their pins and packets
remain retained history. The [new source review packet](../research/evidence/cms-review-f9b4-20261227.tar.gz),
SHA-256 `3da4cbcf0a75828808a3de682f94d2ecba1e679f6fc47aeee4a5d112f449154a`,
contains both complete standard revisions, their exact delta, ADR-0047, both
Effect and Resources README revisions and their delta, and both lifecycle
candidate README copies. These are non-authoritative review bytes, not installed
execution evidence. The lifecycle candidate README remains unchanged at
`666ceada72139a12f1b1de47a3160fd79ef3f1c7664a065cb04d5ea538bb30d4`.

The disposition is specific to the actual consumer execution models:

- Host and plugin-instance roots use native `effectFor`, Layers and the owning
  Effect scope. ADR-0047 explicitly retains that separate contract. No Promise
  context guard or second resource owner belongs in these roots.
- The fixed browser client uses `createScope` and `resources.setup` directly,
  with observation in that same lifetime. It has no Assembly entry or prepared
  Promise run to validate. Its existing lifecycle and bundle checks stay intact.
- The passive Title TEST Promise entries construct facades around supplied
  capabilities and borrowed runtime inputs. They have no resource-owning
  `scoped` adapter, previously wrapped scoped factory or custom entry wrapper. The
  existing Conformance smoke and isolation tests use those actual pure entries.
  There is no declared Promise scope requirement to migrate in these roots.
- The independent scale fixture acquires its file before its Promise factories
  and retains its own generation cleanup owner. Those entries construct only
  passive ports; this review does not convert that owner into an Assembly scope.

At that source-only review the cohort and SDK pins stayed unchanged. That review
claimed no installed Promise scope-preflight behavior. A future resource-owning
Promise entry must follow the canonical adapter and wrapper rules and qualify
its selected SDK; it cannot inherit the pure Title disposition. There is no
consumer source fix or extra guard justified by the current roots.

The Host and Title profile checks reject the previous source identity and
packet bytes as well as a moving revision. Required Linux validation is
`pnpm architecture:host-profile`, `pnpm architecture:feature-module-profile`,
`pnpm architecture:feature-module-profile:test`, `pnpm qualification:title-cms:check`
and `pnpm docs:quality`. Existing Host native, browser and installed qualification
receipts keep their exact source scope; this metadata change claims no new
runtime result or completed adoption. Accepted ADR bytes remain unchanged.

### Owner testing surfaces in the FMS mapping

The platform mapper includes the standard testing role and the direct TypeScript
files of each owner's `testing` directory as testing surfaces. The pinned FMS
0.4.17 API already supports this distinction. A feature test may use a visible
neighbor's testing fixture; production code cannot. A private sibling and a
foreign composition contract remain unavailable to that test. The fixture
controls exercise each case through the same installed checker and mapper.

This mapping does not repair the separate source-policy duplicate entry, foreign
composition imports, use-case export violations or missing support-file
observation. An invalid source baseline leaves source negative controls unproven.
The reviewed f9b4 pin, packet, native execution choices and pending adoption
remain unchanged. Required Linux validation includes the FMS profile tests and
actual profile check after source owners finish their fixes.

### Observing the actual composition files

The platform source observation includes the already declared production
`src/composition` files and the one exact Host fixture wiring file,
`packages/host/test/composition/version-application/graph.ts`. The latter
must exist and contains generated wiring over the same production module list
and borrowed inputs. Test values, clocks and assertions stay in the root
harness. No extra feature or copy of the production graph is introduced.

Only feature declarations, module entries and static groups are composition
surfaces. The mapper does not publish arbitrary composition helpers. Controls
admit those entries from an observed composition, reject a private helper from
the same file, reject application access to an assembly entry and reject a
missing declared fixture. Existing owner testing surfaces remain restricted
to tests.

Installation and storage fixture values now belong to the actual installations
feature's testing surface. Whole Host scenarios remain root integration tests,
covered by their required native and source-policy checks. They are not assigned
fictional feature owners or selected as FMS feature tests. This uses the pinned
0.4.17 API as documented; no shared SDK change or scope exclusion is required.
The reviewed f9b4 pin and pending adoption remain intact. Required Linux checks
are the FMS mapper tests, actual profile, Host profile and source gate; this
source-only change claims no execution receipt.

### Directory ingress for the pinned source observer

FMS 0.4.17 observes directories, not individual file roots. The mapper passes the
production composition directory and the dedicated version-application fixture
directory. Its classified composition list remains the existing production
composition files plus the exact fixture `graph.ts`. A fixture sibling is
observed as an ordinary module file and receives no composition privilege; the
installed-checker control proves that its assembly import is rejected. A missing
declared graph still fails before observation. No source fact is filtered and
no broader test directory is admitted. The SDK, feature registry, f9b4 pin and
source-policy test ownership remain unchanged.

### Linear common candidate on the published native cohort

The common source is composed over upstream `b8c4b30ecfc9c4b669f09222b129565279ad7ae6`,
retaining its public release split, native qualification command and published
Core/Assembly 0.9.0, native Effect adapter 0.4.0, Conformance 0.7.0,
Resources 0.3.0 and LMU 0.6.0 pins. The fixed browser client selects
Observation 0.3.0, whose Resources peer belongs to that cohort. Effect remains
4.2.2. The earlier common SDK runtime receipts remain historical evidence;
they do not qualify this new dependency graph.

Host and Title select the upstream f9b4 review packet, SHA-256
`2e2c6d8df1b2245b9bddeab5190ec3f2729a3f6f478ffc05611bf7d453bc1356`.
The separate common packet, SHA-256
`3da4cbcf0a75828808a3de682f94d2ecba1e679f6fc47aeee4a5d112f449154a`,
remains unchanged. Both retain the same reviewed normative source; their packet
bytes and comparison histories are distinct. No moving standard is selected.

The native command retains both actual root smoke campaigns and the full
current inventory. The root isolation scenario borrows installation custody,
session and archive facets from one acquired installation owner and checks
all 26 native entries. The two Running isolation and partial-build controls
live with that root harness, since they compose real foreign providers. Their
assertions and the existing feature lifecycle tests remain selected by the
same mandatory native command. No feature dependency grant or second storage
claim is introduced.

Fresh qualification must cover frozen peer resolution, tooling and types,
source/FMS/profile/topology rejectors, both native roots and all isolates,
held and nested work, retirement, updates, cleanup, client lifecycle and bundle,
installed public declarations without Effect, Title peer contexts and the
closed LMU archive packet. Notes and sandboxed renderer execution retain their
separate obligations. This source union claims no new execution receipt or
production admission.

### Reviewed native testing guidance successor

The exact reviewed standard is now Get Modular
`1f16208af765a163af63b6076f3e923ed4aae30e`, full-document SHA-256
`71911b822e9de8ec3124bf53151429a84e48b39f999bcf390bbc75e898ae6f2f`. The previous f9b4 packet
remains historical evidence. The successor packet
`docs/research/evidence/cms-review-1f16208.tar.gz`, SHA-256
`31d543ab033be386ee47394d3831b8c7ab1a063cbbd10a43a046fc80d2f7c348`, retains both complete
documents and their exact diff. The Consumer Module Standard section is
byte-identical; seven lines in native construction document fresh borrowed
input recipes available from Effect adapter 0.4.1. This metadata migration
keeps the installed 0.4.0 cohort and existing static-input semantics. It
asserts no adapter upgrade, new execution receipt or production admission.

Native Host keeps Effect Scope and connection custody. The browser keeps
Resources and Observation; passive Title Promise roots and their scenarios
remain unchanged. Title mirrors select the same packet without changing
their sources, peer context or qualification claim. The optional lifecycle
kernel is not selected and no second lifetime owner is introduced.

### Typed application calls (candidate)

The Host's `commands` revision 11, `calls` revision 5 and `actions`
revision 8 modules carry an optional
canonical input/output shape from a typed application call to the same captured
operation generation. The shape is descriptive compatibility, not authorization. Actions revision 8 and Calls revision 6 reject older incompatible contracts; Running retains the reviewed collection revision 6.
The existing Host owns permissions, object policy, generation admission and
cleanup; native Effect remains the executor, and no new resource owner or dynamic
lifecycle mechanism is introduced. The raw string/JSON path remains available.
The scoped candidate evidence includes `packages/host/test/root/typed-app-call.test.ts`, the revision and capture
rejectors, and the Notes installed-archive call in `fixtures/notes/e2e/typed-app-call-staged.test.ts`
using `fixtures/notes/e2e/typed-app-call.integration.ts.template`.
These checks do not by themselves qualify production adoption or a release.

### Source-bound view delivery (TEST candidate)

Commands revision 11 returns a private value and retained source-current check for a
view call. The connection checks that authority and its own source binding
synchronously at dispatch; ordinary application calls retain their existing
semantics. The existing Host and native Effect execution own admission and
settlement; no lifecycle owner is added. The optional lifecycle kernel is not
selected for this bounded change. `packages/host/test/root/view-commands.test.ts`
exercises held reads, revocation, disable and the dispatch seam; the Commands
revision probe rejects revision 10. This synthetic Host evidence does not qualify
production adoption. The pinned standard at `1f16208` is byte-identical to the
current upstream document at `6f367312` as checked for this candidate.

### Application-owned collection (TEST candidate)

The Host composition supplies an immutable application-collections input to
the existing Actions and Names modules through required native Effect slots.
Names revision 3 binds checks to an explicit area; Actions revision 8 consumes
the same area selection and refuses incompatible persisted contribution rows
when rebuilding its plan. A Core manifest predicate compares the author target
fingerprint for both admission and plan construction. The application owns its
point and built-in callback for the Host lifetime; the editor owns each request.
This adds no registry, feature module, or second resource owner. The dynamic
lifecycle-kernel candidate is not selected: existing Host capture and retained
RootLease own invocation and settlement. The rejection and area probes are in
`packages/host/test/root/application-collection.test.ts`,
`packages/host/test/features/actions/application-collection-plan.test.ts` and
`packages/host/test/root/typed-call-revisions.test.ts`. Installed two-author
and final CMS/FMS qualification remain pending.

The hand-written Host and feature wiring oracles include both collection slots;
the revision probes reject an incompatible provider and a missing required input.
The native single-run Scope test checks exclusive storage writer handoff across
two fresh handles. This is not the multi-attempt `@get-modular/effect` 0.4.0
smoke with a static input: the storage contract fences each handle permanently
after its Scope releases it. The TEST smoke supplies a fresh input on every
attempt; the final CMS run remains pending and writer fencing is not relaxed.

### Connection claim evidence

Connections revision 4 returns `{ claim, size, fileDigest }` from the trusted
opt-in claim facet of the existing connection capability. Its pure contract
leaf is classified as type-only;
`asset-claims.ts` remains an internal connection helper. Neither is a new
composition node or cleanup owner. Trusted Notes composition supplies the
existing asset owner; renderer messages cannot mint claims.

The Host profile requires both `asset-claims.test.ts` and
`claim-compatibility.test.ts`. The latter checks the actual revision 4
descriptor positively and refuses same-ID revision 2 and 3 providers with
`binding.compatibility-mismatch` before construction. The unchanged Host
package test command selects both through `test/**/*.test.ts`; the profile
rejects replacing that discovery with a no-op. Both normal repository check
routes retain package checks. Runtime, typing and installed Notes results
remain claims of their exact joined qualification receipt.

The receipt source checkpoint is
`c4e6a84458200f0cda98897c065a20d352a24422`. The compatibility file also
contains the token-only return type-negative. Receipt validation and bounded
admission controls remain in `asset-claims.test.ts`,
`packages/host/test/features/client/claim-frame-receiver.test.ts` and
`fixtures/notes/e2e/claim-broker.test.ts` for the same joined run.
The reviewed CMS pin and retained packet above remain unchanged.

This paired metadata candidate requires Title owner review of its three
mechanical standard mirror edits before promotion. Its retained packet and
source inventory are not a qualification receipt; all actual checks must use
the exact joined Host and Notes candidate.

### Reviewed choice TEST candidate

Commands revision 11 retains the grouped internal call context (actor, open objects and expected schemas) without changing the public Area or page protocol, and adds the existing installation-custody capability as a required slot. A guarded choice shares the existing owner of each target and contributor installation in deterministic order, checks the observed installation and Choices record, and releases custody before settlement. Effect scopes own these short holds; no additional lifetime owner or registry is introduced. Actions revision 8 exposes its own existing replacement eligibility policy to Commands, so the reviewed path and published plan use the same rule. The existing area review owner issues bounded, expiring references bound to actor and connection; no second registry is added. The application Rights port remains asynchronous: manage is checked before custody and is not atomic with external ACL changes. The checked connection is tested before dispatching the storage write. TEST-only; this does not qualify a UI or production rollout.

### Application collection type entry

The Actions feature exposes the existing application collection declaration through
`features/actions/collection.ts`, an exact type-only public surface also exported
by the feature facade. This lets the public Host declaration depend on that data
contract without traversing the internal Effect-based Actions port. The entry adds
no module, runtime owner or additional application registration mechanism.

### Synthetic Notes startup cleanup

The existing Host scope, Notes application closer and SQLite guard retain their
respective ownership during startup failure. Notes closes the database only after
the Host reports complete and settled; unresolved cleanup keeps the guard and
original failure available to the existing caller. No second lifetime owner is
introduced. A failed Host construction waits for its native scope unwind and
disposer; bounded cancellation of startup is not claimed.

### TEST-scoped application view opening

Commands revision 12 and Connections revision 5 add a narrow, trusted application opening for one unmapped add-view on an installed place. The Commands owner resolves the active contribution and the place owner's input schema; the connection owner retains the validated, detached input and one monotonic application authority check for that connection. The same native Effect connection scope owns the reference and its subscriptions. The application aborts its signal when it revokes the scoped read and clears its own privileged cache through the supplied callback; this does not close the view or connection. Closing a connection detaches only its own listener. The callback cannot erase arbitrary copies retained by a plugin. Ordinary listings have no retained input and cannot satisfy object-bound calls. The application remains responsible for selecting and authorizing the object, and no client input confers authority. These are synthetic TEST boundaries, not a product SPI or rollout. Revision rejecting probes cover the prior Commands and Connections shapes.

The connection owns one native Effect scope; each admitted watch, ask and asset request forks its own child scope. Stop fences that request before observing its close, while connection close fences all requests and retains the parent until their native finalizers settle. A timeout or failed cleanup remains debt, not proof of physical release. This server-side scope tree does not establish nested-view admission, renderer settlement, or a trusted renderer acknowledgement.

Commands revision 14 and Connections revision 11 add an internal trusted-composition carrier for an already admitted connection opening. It resolves the exact live parent generation, accepts only its declared panel point and schema-valid input, and rechecks parent and child sources after asynchronous work. The Host maps detached point input and admits each child under the connection scope with its own source and rights. Calls revision 6 observes retained leases for child call settlement without changing the root owner. The carrier is never a page or plugin wire method; renderer settlement and durable event holds remain separate. Revision probes reject the prior shapes.
