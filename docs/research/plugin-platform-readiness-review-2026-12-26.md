---
id: research.plugin-platform-readiness-review-2026-12-26
type: research
status: active
owner: architecture
summary: Assesses plugin Host and kit readiness, live updates, data safety and scale, with proposed remedies and acceptance scenarios.
---

# Plugin Platform Readiness Review 2026-12-26

**Design deliberate extension into each feature, including backend operations.** Where a
useful default exists, the application should contribute it through the
same point. A team can
then add another contribution without changing the feature owner or
releasing the shell. Keep invariants in the small trusted part of the
application. Keep the cost of a new place independent of the number of
existing plugins.

| Review area | Start here |
| --- | --- |
| Application architecture or a new feature | [The Projects example and boundary choices](#designing-applications-around-extension-points) |
| The existing Host or Kit | [Specific changes to current code](#changes-to-the-existing-implementation) |
| Migrations and live replacement | [Proposed step 7 amendments](#amend-the-update-and-recovery-plan-before-step-7) |
| The page, client protocol or author tools | [Steps 8 and 10](#reduce-the-cost-of-adding-views-and-tools) |
| Delivery and adoption | [Card changes, score targets and evidence](#delivery-map-and-evidence-for-higher-ratings) |
| The original review | [Scores](#architecture-and-readiness-scorecard), [code findings](#p1-findings-in-the-current-code) and [planned contracts](#p1-findings-in-the-planned-contracts) |

## Scope and authority

**Keep the architecture and defer application adoption.** A plugin can
declare an operation, use another plugin through a contract and keep logic
independent of a view. A product can own the meaning of an operation and the
decision to allow it. That division is worth preserving across applications.
The largest remaining design cost is making a change mean the same thing to
storage, running work and an already open page.

This is a review of [EF at 431f549](https://github.com/agent-teams-ai/extension-foundation/tree/431f549ccfa12c2de674e4016b8b3c6aa3b64044)
on 2026-12-26. File links below refer to that tree. The working plans also
included edits based on `edd343a` and the planning cards for steps 7, 8, 10 and
11. The [carried-forward plans](https://github.com/agent-teams-ai/extension-foundation/tree/16a416f7b9dce9d7333e2bc8b10d3dd60d01d13b/docs/architecture/plugin-platform)
preserve the five pending document changes before these amendments.
The working cards are separate. Each finding records the rule as reviewed.
Later card decisions took precedence over older plan text in that comparison.

The findings and scores describe the original snapshot. Read the
[feature design rule](../architecture/plugin-platform/README.md#feature-design-rule)
and [revised order of work](../architecture/plugin-platform/README.md#order-of-work)
for the proposed response. Where this report quotes a contradictory earlier
rule, use the revised plan for future work. Updating a plan leaves the
implementation, accepted decisions and qualification status unchanged.

The baseline already contains permission features, migration step definitions
and contract tools. Its [public Host input](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/commands/contracts/host.ts#L26)
still selects `test-allow-all`. The [composition root](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/composition/host.root.ts)
does not yet wire the full access path. [Integration work](https://github.com/agent-teams-ai/extension-foundation/pull/161)
is outside this snapshot. Findings about individual Host features describe
their code even where the public Host cannot exercise them yet. The
[fixture decision](../decisions/0028-qualify-the-plugin-platform-on-fixtures-before-applications.md)
and the [execution decision still open](../open-decisions/OD-004-isolated-execution-of-plugins.md)
matter independently. Successful fixture work alone cannot establish safety
for code from arbitrary authors.

This report uses source inspection and identifies a few earlier local
observations explicitly. No new test suite, benchmark or platform matrix was
run for this document. Each acceptance example below is proposed work.
P1 means address before relying on the affected safety or data guarantee.
P2 means a concrete consistency, usability or scaling problem. No P0 was
established in this scope. No claim of exhaustive security coverage is made.

The baseline review identified five P1 findings in code and four in
proposed contracts. The step 7 amendments below also address a state ID
that disappears and later returns. Start with the [code findings](#p1-findings-in-the-current-code)
for Kit and settings, the [contract findings](#p1-findings-in-the-planned-contracts)
for updates and views, or the [recommended order](#recommended-order-of-work)
for delivery planning.

## Evidence and lessons

### Architecture and readiness scorecard

Scores are judgments on a ten-point scale. Five means a useful but incomplete
path, eight means a strong design with specific remaining gaps, and ten would
require convincing evidence for the intended use. The scores measure different
properties and should not be averaged into a release decision.

| Criterion | Score | Main reason |
| --- | ---: | --- |
| Code quality | 8 | Small, explicit domain operations and typed failures. Some cross-record failures and external inputs escape that discipline. |
| SOLID | 8 | Narrow ports and separate adapters. Settings commit still has to coordinate several independent owners without a recovery contract. |
| Clean Architecture | 8 | A composition root, domain policies and infrastructure adapters. Most framework details stay behind the public API. |
| Domain-driven design | 8 | Requests, grants, settings, installations and activities have distinct meanings. The lifetime of a root activity and of a pending write needs equal precision. |
| DRY | 7 | One generated manifest is a strong choice. Archive acceptance has diverged between two readers. |
| Modularity | 9 | Explicit composition, typed contracts and feature ownership give a good place for changes. Some provider wiring remains temporary. |
| Organization and workspace rules | 8 | Foundation ownership, explicit dependencies and fixture-first admission fit. Useful replacement and the external developer journey remain to be demonstrated. |
| Live Module Updates alignment | 7 | Correct owner and useful lifetime machinery. The current adapter refuses replacement and the planned recovery rule loses uncertainty. |
| Coherence of code, cards and plans | 7 | Stable main concepts, conflicting rollback, client cancellation, release and automatic update rules. |
| Practicality for authors and agents | 7 | One author route, generated contracts and actionable diagnostics. Trial plans and simple forms still expose ambiguous behavior. |
| Practicality for app integrators | 6 | The product can keep its UI and policy. Storage, lifetime and recovery semantics still require too much inference by each adapter author. |
| Security and isolation readiness | 4 | Cooperative execution, test access wiring and author tooling with ambient authority limit the trust profile. |
| Readiness for large installations | 5 | Explicit limits and planned budgets. Repeated graph work is visible already and no target-scale result is claimed here. |
| Readiness for real applications today | 4 | Useful parts exist. Missing end-to-end access, switching, UI and qualification affect the main adoption path. |
| Long-term reuse potential | 9 | Stable author contracts can outlive the executor, storage and framework choices if the identity and recovery boundaries below are settled first. |

### What to keep and where to simplify

- **Keep ordinary modules ordinary.** Use Get Modular for composition. Use the
  plugin Host where independent installation, permissions, versioning or
  removal matter. A static application feature should not have to implement
  package management to use a typed capability. Keep one replaceable unit per
  coherent capability and leave unaffected siblings in place.
- **Keep the six actions and one author route** in
  [ADR-0024](../decisions/0024-shared-plugin-host-and-six-actions.md). Show
  authors a minimal place and one contribution first. Introduce wrapping,
  replacement, migration and custom views only when the author needs them.
  Preserve the split between [logic and views](../decisions/0029-separate-plugin-logic-from-views.md).
- **Keep decisions with their owner.** Get Modular owns composition. The
  artifact planner selects package versions. The Host decides which installed
  plugins may run and explains why. Live Module Updates (LMU) coordinates a
  generation switch. The application supplies its rights, durable adapters,
  concrete capabilities and presentation. A relation graph explains links.
  Making it another source of activation decisions would create drift.
- **Share rules where a disagreement has consequences.** Extract the pure
  archive rules described in C10. Repeated private key formatting alone does
  not justify shared storage access, a common service bag or imports across
  feature internals. Use common fixtures for identical encodings. For a generic
  lifetime requirement, evaluate the existing Get Modular mechanisms through
  LMU first. Adding another generation manager beneath the Host would split
  responsibility for the same work.
- **Keep a small application path.** A headless fixture should declare one
  operation, give the Host its existing storage and rights adapters, install a
  plugin, observe a decision and close. A second fixture can add a page and
  nested places without changing the first one's plugin logic. Keep step 8c,
  framework bridges, styling and custom components optional for that first
  journey. A new app should never need to reproduce the update protocol.

These recommendations follow the [organization standard](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md#live-update-first-start-here),
the [ecosystem ownership model](https://github.com/agent-teams-ai/.github/blob/main/docs/architecture/ecosystem-vision.md),
the [module standard](https://github.com/agent-teams-ai/get-modular/blob/main/docs/architecture/common-assembly.md#consumer-module-standard)
and the [EF adoption record](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/README.md#adoption-record). The
scores describe design fit. Formal conformance requires separate evidence.

### P1 findings in the current code

#### C1. The child receives the full developer environment

[process.ts, lines 16 to 24](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/process.ts#L16)
copies the parent environment into the process that runs the probe. A build
worker or local developer may have credentials in that environment. Running
plugin code in a separate process preserves that ambient access.

**Proposed change.** The Kit process adapter should construct an explicit
minimal environment for each role. Start plugin probes and migration examples
without ambient credentials or inherited runtime options. Keep any additional
toolchain requirements separate and document each required variable. Confirm
that the process adapter actually replaces the environment.

**Acceptance.** A synthetic parent-only marker is absent during import and
step evaluation. A normal project still builds on supported systems. Use
synthetic values throughout and keep their contents out of diagnostics.

#### C2. Network restrictions vary across the supported Node lines

[Sandbox execution](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/sandbox.ts#L68)
passes permission and file-read flags. The [injected guard](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/guard.ts)
records selected source-level effects. An earlier local observation with the
same permission flags allowed a loopback listener on Node 24.24.0 and denied
it on 26.15.1. This observation covers that operation on those versions only.
It does not establish a security boundary on either line.

**Proposed change.** Define the supported probe execution profile separately
from the Host runtime range. Require an execution environment with the expected
network policy before importing unknown code. If unavailable, return a clear
unsupported-profile diagnostic or use a separately qualified executor. Keep a
trusted local authoring profile explicit. Account for fixtures that launch Kit
through the current Node executable. A blanket change to Host support would
have a larger impact than the affected tool.

**Acceptance.** On each advertised probe profile, harmless local network
operations are denied by the execution boundary or the probe is refused
before import. Document what remains cooperative. Keep the
[Host isolation limit](../architecture/plugin-platform/execution-and-isolation.md#now)
visible separately.

#### C3. A child report can influence parent file operations too early

[Report handling](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/sandbox.ts#L127)
accepts a marked JSON result ahead of the exit status, then
[casts the value](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/sandbox.ts#L151).
[Inspection](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/check.ts#L80) builds
output and judges examples before reading the completed manifest. The
[parent writer](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/authoring/sandbox.ts#L195)
uses reported step paths and substitutes empty content for missing bytes.
Earlier observations included a malformed report causing an exception and
an apparent success surviving a failed exit. The path concern follows from
source order. No external file overwrite is claimed.

**Proposed change.** Require a successful process result and a bounded, closed
report schema before use. Check source references and step paths against
parent-owned project and build information, require each expected output
exactly once and enforce destination containment before writing. Preserve the
full final manifest validation after calculating step metadata. Give malformed
reports one stable failure result across Kit commands.

**Acceptance.** Invalid structure, failed exit, missing bytes or an invalid
destination each fail before the corresponding file operation. A normal
one-way migration example still contributes its correct manifest marker.

#### C4. Losing the save acknowledgement can orphan a replaced secret

[writeOwner](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/settings/application/use-cases/save.ts#L142)
returns old references only after acknowledgement. If storage commits a token
rotation and the reply is lost, cleanup considers just the newly allocated
references. The new token can work while the old one remains in the vault.
[Removal](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/settings/application/use-cases/remove.ts#L13)
can discover only the current references. The existing
[lost reply case](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/test/features/settings/settings.test.ts#L182)
should also account for the old value.

**Proposed change.** Give settings a recoverable record of references pending
retirement with the same conditional write that replaces them. Reconcile
uncertain outcomes against the authoritative record. Remove an old reference
only when it is no longer held, retry failed removal idempotently, and retain
the obligation through restart and uninstall. Store references only.

**Acceptance.** Cover failure before commit, lost reply after commit, failure
of vault deletion and restart between the two stores. The selected secret
always remains usable and no retired reference survives successful cleanup.

#### C5. One save can leave a partial address and token change

[commit](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/settings/application/use-cases/save.ts#L179)
writes owners independently. A request changes a shared server address and
a personal token. If the address commits and the token write fails, the old
token no longer matches the destination. [readSecret](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/settings/application/use-cases/secret.ts#L29)
correctly withholds it. The user loses a working configuration. There is no
evidence of transmission to the wrong address in this scenario.

**Proposed change.** The smallest safe first contract rejects a coupled change
across owners before any write. A deliberate address change should explain
which personal tokens will stop working until their owners confirm the new
destination. If one atomic Save becomes necessary later, stage both records behind one
conditional publication with explicit recovery. Never weaken destination
checks or assume that a compensating write always succeeds.

**Acceptance.** For an atomic implementation, inject failure at the second
owner. Either the request was
refused before mutation or readers see one complete approved pair. A change to
a shared destination still requires fresh consent where appropriate.

### Live Module Updates and the research record

The [November study](live-module-update-design-validation-2026-11-23.md#observed-native-results)
observed a delayed disposer removing a successor at the same route, a setup
failure hidden by completion of an outer action, and different completion
semantics for repeated close. These observations give concrete review criteria.
They are historical evidence from other implementations. EF needs its own
evidence for each claim.

Compare the [original operation design](../architecture/live-module-update-operation.md#one-complete-operation-with-separate-facts)
with the maintained [LMU operation contract](https://github.com/agent-teams-ai/live-module-updates/blob/915ff4053907b6692166cbb692065cbc44ae0d3e/docs/architecture/cooperative-operation-usage.md)
and [module examples and support limits](https://github.com/agent-teams-ai/live-module-updates/blob/915ff4053907b6692166cbb692065cbc44ae0d3e/docs/architecture/agent-module-reference.md).
The EF workspace [pins LMU 0.5.1](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/pnpm-workspace.yaml#L29). Keep the
installed contract distinct from the upstream documentation revision.

| Obligation | Current EF evidence | What the planned switch must add |
| --- | --- | --- |
| One admission and switch owner | [openRuntime](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/running/adapters/runtime.ts#L128) delegates invocation and close to LMU. Its [fixed authority](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/running/adapters/runtime.ts#L101) refuses updates. | Keep the same owner when enabling D4. A replacement should not require a second generation selector in commands. |
| Precise lifetime | [stopRecord](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/running/application/records/plugin-records.ts#L23) shares an original stopping promise and checks record identity before deleting it. | Bind disposers, schedules, UI and state read permissions to their exact lifetime. Old cleanup must never remove a new registration. |
| Track actual work | [entry](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/running/adapters/runtime.ts#L18) records work still running after the cancellation grace period. | A caller receiving cancellation does not prove that work ended. Keep its hold or fence its effects and keep the remaining debt observable through close. |
| Authoritative change | S7 gives version, digest and data set one installation record. D4 gives LMU a publication adapter. | Bind the exact request, expected revision and basis at publication. Preserve uncertainty and resolve the original request even after a lost response. |
| Useful adoption | A running status is available. The page and migration contracts are still planned. | Observe a useful operation or render on the intended data revision. Report publication, adoption and old cleanup independently. |

### P1 findings in the planned contracts

#### R1. An unknown publication survives a polling deadline

D4 rules 4 and 5 keep four recent receipts and reconcile an unknown result
three times. I7 rule 4 then stops, settles and infers success from the current
generation. The [storage port](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/installations/contracts/storage.ts)
has no guarantee that an outstanding request cannot commit after a failed
response. The [LMU authority contract](https://github.com/agent-teams-ai/live-module-updates/blob/915ff4053907b6692166cbb692065cbc44ae0d3e/docs/architecture/cooperative-operation-usage.md#canonical-authority)
requires evidence about the original attempt.

Suppose A is current, publication of B loses its answer and a subsequent read
still sees A. Restarting A and reporting a definite failure would be unsafe if
the write later commits B. Conversely, seeing the expected generation alone
does not identify which attempt produced it. A fixed receipt count is safe
only with a proven bound on unresolved attempts and replay.

**Proposed change.** Keep the wait budget for the caller. Preserve an explicit
pending outcome, the original request identity and necessary data holds in
the authority. Reconcile through LMU. Require a terminal receipt or a storage
guarantee that prevents a late commit before abandoning a candidate or retrying
a conflicting change. During uncertainty, fence conflicting writes and cleanup.
A recovered process must distinguish pending work from a fresh attempt.
Define the supported single-writer scope and how a second process is excluded.

**Acceptance.** Delay commit past the third lookup, lose the success reply,
restart during uncertainty and let later successful updates rotate ordinary
history. No second publication, deletion of possibly live data or invented
failure. Exercise LMU's authority contract against the actual EF adapter.
Only an unresolved attempt needs special retention.

#### R2. An older schema can silently drop a field on rollback

D3 rule 3 for `takeBack` cleans a value against the first fitting `anyOf`
branch after `down`. For two closed shapes `{a}` and `{a,b}`, a new record
`{a,b,extra}` can become either `{a}` or `{a,b}`. Reordering the schema can
change what the user sees. Keeping the newer set helps recovery. It does
not prevent edits of the reduced record or guarantee a later merge.

**Proposed change.** Preserve the existing exact-copy rule for records
unchanged since migration. For changed records, accept an already valid
value. Where projection is necessary, permit it only when all successful
projections agree on the same canonical result. Otherwise require an explicit
`down` that yields an unambiguous valid value or refuse the preserving rollback
before publication. Keep restoration of the earlier snapshot an explicit choice.

**Acceptance.** Reverse the branches, include nested arrays, and exercise
both changed and untouched records. Results or refusal must be identical in
both orders. On refusal, the original active set and the retained copy remain
readable and unchanged.

#### R3. Rollback consent can refer to an obsolete target

I7 lines 33–41 re-evaluate update consent. Lines 53–60 only carry the missing
requirements part of that rule into rollback. A person approves restoring
the snapshot from before A → B. Another operator has since installed C. The
old answer could now be interpreted as C → B and hide different writes.
The existing one-way example covers changed data while the target stays fixed.

**Proposed change.** Bind consent to the area, subject, installation revision,
current and target identities, relevant data sets and offered choices. Keep
the preview on the Host, just as V1 proposes for installation. Re-read and
compare it under the command boundary, re-evaluate permissions, and check
state-dependent eligibility after obtaining the applicable write hold.
Condition the final publication on the expected revision. Return
`revision-changed` and show a fresh preview if the approved transition changed.

**Acceptance.** Try a concurrent update, reinstall of the same version, newly
written one-way data and a different subject. A stale answer never changes
the selected data set. Include update and rollback in the page protocol for
retained previews.

#### R4. A page can outlive the installation that authorized it

S8 line 60 identifies a view by plugin, version and contribution. V2 checks
the version for calls. The same version can be installed again with different
bytes, or the same bytes can run in a new lifetime. An old page can then
call a newer implementation, attach to its state or request different bytes
under an old cache identity.

**Proposed change.** Have the Host issue a view reference scoped to the area,
installation lifetime, generation and contribution. Use the digest and path
for file identity. Validate the reference on calls, watches and file reads
along with current rights. A digest alone cannot distinguish a reinstall.
On replacement or explicit denial stop the old subscription, invalidate its
protected cached value and ignore late frames. Treat transport loss separately
from revocation. A timed-out mount that resolves late must dispose only its
own resources.

**Acceptance.** Reinstall with the same version and changed bytes, then with
the same digest and a new lifetime. Delay an old mount and a state response
until the successor has rendered. The old reference is refused, old content
cannot populate the new cache and late cleanup leaves the new view intact.

### P2 findings in code and tooling

#### C6. Contract archives can overwrite an unrelated dependency

[Kit use](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/contracts/use.ts#L65) replaces the
slash in the plugin ID with a dash. At version 1.0.0, `acme-p/test` and
`acme/p-test` both produce `acme-p-test-contract-1.0.0.tgz`. The second
write can change what the first dependency resolves to.

Use distinct encoded owner and plugin segments or an immutable content
identity. Refuse conflicting existing bytes. In the same workflow,
[manifest-file.ts](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/contracts/manifest-file.ts#L31)
uses a fixed temporary name. Give each writer an exclusively owned temporary
file, and serialize or detect conflicting manifest edits. Accept when both
dependencies resolve to their own contracts, repeating a command is harmless
and an unrelated temporary file survives.

#### C7. A concurrent activity can forget another activity's grant

[useGrant](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/grants/domain/grant-list.ts#L126)
drops used grants for other roots, even for another grant ID. A consumes X,
B consumes Y for the same plugin, then A resumes and asks for X. The
[contract](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/grants/contracts/grants.ts#L21)
promises repeat use for the original root. A may be asked twice.

Bind a spent grant to its root through that activity's lifetime. Preserve
explicit revocation. Retire completed roots under a bounded policy that
cannot turn a spent grant into a fresh one. Cover interleaved A, B, A,
revocation while A waits and a capacity limit with both roots active.

#### C8. A nonempty history can display no activities

[listActivities](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/history/application/use-cases/list-activities.ts#L19)
reads twice the requested number of raw lines.
[joinActivities](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/history/domain/activities.ts#L16)
needs starts. Twenty recent decisions can hide every activity for a limit of
ten. Finishes of long-running work can likewise displace their starts.

Page by matching starts and join results by activity ID, or give the storage
port a bounded cursor with stable ordering across equal timestamps. Keep
retention gaps explicit. Cover interleaved decisions, equal times, separated
starts and finishes and a genuinely incomplete activity.

#### C9. Starting several plugins repeats graph selection

[startMissing](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/commands/application/use-cases/settle.ts#L58)
runs selection again after every successful start. For N initially missing
plugins that all start, that loop alone selects N + 1 times. A success only
changes the running map, which is not an input to selection.
[Cycle detection](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/commands/domain/select-active.ts#L37)
walks reachability repeatedly. [readArea](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/commands/application/use-cases/read-area.ts#L12)
also reads each manifest in sequence. The impact on latency remains unmeasured.

Reuse the ordered selection for the successful path and recompute when a
failure changes eligibility. Preserve deterministic order, failure reasons
and interruption. Measure storage calls before adding caches. If cycles still
dominate, use a single strongly connected component pass while preserving the
smallest-ID diagnostic. Compare independent plugins, a long chain, cycles and
one failed provider with many dependants. Count selection passes separately
from elapsed time.

#### C10. The Kit and Host disagree on an acceptable archive

[Kit archive reading](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/kit/src/features/contracts/archive.ts#L24)
builds a map before validation and checks listed files. The Host's
[entry gate](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/packages/domain/entry-gate.ts#L32)
and [contents rules](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/packages/domain/contents.ts#L45)
also reject conflicting entries, extra files and inconsistent package
metadata. Authors can generate a contract from an uninstallable package.

Put deterministic path, inventory and metadata rules next to the existing
package layout in EF core, with a shared corpus of acceptance cases. Both
Kit and Host can depend inward on these rules. Keep tar readers, file IO,
hash implementations and admission policy local. A rough design budget is
100–200 lines of shared rules plus 100–200 lines of cases, partly replacing
existing code. The cost is coupling to the package format, already owned by
core. Keep the Node dependencies out of the browser entry. Require identical
structural decisions for duplicate paths, extra files, mismatched versions
and a valid minimal package.

#### C11. An event write can hold shutdown indefinitely

[Event persistence](https://github.com/agent-teams-ai/extension-foundation/blob/431f549ccfa12c2de674e4016b8b3c6aa3b64044/packages/host/src/features/actions/application/records/events.ts#L129)
includes the lock and asynchronous storage calls in an uninterruptible region.
A rejected call can be retried. A storage promise that never settles keeps
the region open and can prevent a scoped retry from draining during shutdown.
This is separate from duplicate delivery after a slow read.

Specify a bounded storage contract or an explicit pending-write obligation
with a fenced late result. Keep the critical section as small as the record
invariant permits. A caller timeout alone cannot establish that the write
failed. An acceptance case should suspend a save, request close and then
deliver its late reply. Expose any outstanding debt and prevent stale removal
of a newer event record.

### P2 findings in the plans

| Source and disagreement | Proposed correction and observable outcome |
| --- | --- |
| I7 scenario 9 expects both an unchanged installation after `busy` and a waiting call served by the proposed new version. | Follow D4's gate rule. With no other switch, the waiting call reaches the original version after timeout. A separate successful case reaches the new version. |
| S8 line 70 uses an existing ID for `stop`. V1 line 10 demands an increasing ID on every message. | Apply monotonicity only to new asks and watches. Define late cancellation as harmless. A watch with ID 1 can be stopped with ID 1 without disconnecting or cancelling another call. |
| W2 lines 13–17 compare field values to infer intent. After initial empty text and local typing, an empty response can be stale or a deliberate reset. | Add an acknowledged edit revision or explicit reset to the field contract. A stale echo preserves typing and a successful submit can clear the same field. Keep this behavior in one framework-neutral implementation. |
| W1 closes and remounts on new input. Step 10 expects unsaved text to survive an update. A new component instance cannot infer the draft. | Name the page as owner of compatible local drafts or require the view to opt in to restoration. Key them by identity and logical field, discard on access loss and explicitly handle incompatible changes. |
| Step 10 lines 54 and 66 use arrays for answer sequences and an object containing `code` for refusals. A list or a currency value can be ordinary data. | Use tagged entries for a returned value, refusal and sequence. A single list, an empty list, a value such as `{code: "USD"}` and a scripted refusal must round trip distinctly. |
| Step 11 line 11 permits E5 after step 10 alone. Lines 70–71 remove `private` but require E1–E4 under [ADR-0030](../decisions/0030-author-kit-package.md). | Permit documentation and private packaging preparation in parallel. Require E1–E4 before changing eligibility. E7 still owns publication. A missing fixture result must leave the package private. |

### Planning drift and excess complexity

The [updates section](../architecture/plugin-platform/contract-host-and-data.md#updates)
describes automatic installation by default. D5 explicitly limits the first
delivery to notifying the user of an available version. Use notification only
in the first-release plan and UI. Keep automatic installation conditional on
its missing origin and blocking policies. D2 and I7 defer export. Remove the
obsolete export scenario from the first-release checklist while retaining
the data safety requirements.

The [overview](../architecture/plugin-platform/README.md#plans) still estimates
750–1,250 lines for step 7. The eight rows in S7 total 4,150–6,850 including
tests. Likewise 8c is 300–500 in the overview and 1,100–1,850 across Y1, Y2
and I8c. These are planning estimates with different levels of detail.
Update the schedule from the detailed estimates and track actual size separately.
Give one maintained breakdown ownership of estimates. Link it from the
overview and keep delivery dependencies with the cards.

The valuable complexity protects durable data, permission decisions and
running work. The avoidable complexity appears when every author has to
learn migration internals or every application has to rebuild the same UI
protocol. Keep the small consumer path independently usable. Prefer a
documented refusal for an ambiguous migration to a more elaborate automatic
converter. Keep spots, windows and nested places as optional presentation
features. Give the application a stable fallback if a contribution fails or
finishes after its replacement.

## Open questions and validation

### What would justify use across projects

| Evidence to collect in the existing fixture programme | Decision it supports |
| --- | --- |
| One clean headless installation and a separate UI application use the same packaged plugin. Both provide different concrete rights and storage adapters. Neither imports workspace internals. | Contract portability and cost of adopting the second project. |
| An author and an independent agent each create a minimal plugin, add a dependency, diagnose a refusal, evolve stored state and recover from a failed update. Record edits outside the plugin, undocumented steps and time to the first useful result. | Whether the developer experience works from the public surface alone. |
| Hold a call on A, publish B, observe a useful B result, finish A and delay its disposer. Repeat with lost publication response, failed preparation, failed cleanup and restart. | Continuity, original-attempt recovery and meaningful diagnostics. |
| Exercise [the scale budgets](../architecture/plugin-platform/fixtures-and-end-to-end.md#scale) with 1,000 installed, 200 connected and 50 running. Also record the actual number active in E4, where 50 are described as scheduled. | Distinguish installed inventory from active work. Fifty schedules need not mean fifty active instances. |
| Measure cold start, an unchanged settle, one update affecting 100 dependants, one broken provider and repeated replacement. Report median and tail, storage round trips, selection counts, active subscriptions, retained generations and memory after cleanup. | Identify whether the limit comes from graph work, IO, executing plugins or unreleased resources. Do not extrapolate to thousands of active plugins. |
| Repeat the same shutdown and recovery scenarios with a persistent adapter, a second attempted writer and a reconnecting page. Verify that protected state is no longer readable after explicit revocation. | Scope the first supported deployment to its proven authority, process and trust boundaries. |

The [original admission plan](../decisions/0028-qualify-the-plugin-platform-on-fixtures-before-applications.md)
continues to govern the move from fixtures to products. The
[open runtime and public contract decisions](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md)
remain with their owners. Retain the single Host writer assumption from E1.
An application fleet can reuse a library without sharing a writable runtime
across processes. Multi-writer operation would require separate evidence.

### Recommended order of work

1. Before exposing Kit to unfamiliar projects, close C1–C3. Address C6 and
   C10 before distributing contract archives between teams.
2. Before enabling persistent settings and permissions, close C4, C5 and C7
   and review the integrated access path on its own revision.
3. Before freezing step 7, settle the publication, projection and consent
   rules together. Keep LMU as switch owner. Record how the storage adapter
   rules out a late commit and how cleanup holds survive restart.
4. Before freezing the client protocol, agree on the installation lifetime,
   cancellation and draft ownership rules. Carry the same identity through
   built-in views, custom views and nested places.
5. Before public release, resolve the remaining consistency findings, measure
   the fixture and packaging journeys and publish only the supported profile.

The two choices that most affect future adapters are how
a coupled settings change commits and how an uncertain publication recovers.
Use separate saves for shared and personal settings in the first release.
Keep an uncertain publication pending until its owner can prove the outcome.
Both choices preserve the plugin author model.

## Designing applications around extension points

The [live application vision](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#owner-prioritized-live-application-platform-vision-2026-11-18)
applies to ordinary product development. A team adding a project page or a
task workflow should design how other teams, users and agents can extend it
while the application is running. Built-in features should exercise those
same places and operations from the first day. Packaging, installing and
publishing code solve separate distribution problems.

This section and the sections below propose edits to the implementation
plan. Commands, cards, APIs and acceptance scenarios described as future
work remain proposals. The reference implementation stays at the reviewed
revision. The existing six actions, nested places, live replacement,
up/down migrations and framework choices stay in scope.

### Make a useful default the first contribution

Consider the [projects example](../architecture/plugin-platform/contract-host-and-data.md#the-first-plugin-opens-a-place-and-an-operation).
A team wants the default project overview, an optional History tab, rules
before creating a task, and a different way to present the result on desktop.
Here is the proposed author experience, using the existing vocabulary.

| Step | Who writes what | What falls out of the design |
| --- | --- | --- |
| 1. Ship Projects | The Projects owner declares `projectTabs` with a project ID as input and contributes Overview. The page draws the returned items in its own tabs. | A useful first screen with zero third-party installs. The layout has no branch for each possible plugin. |
| 2. Open a business action | The same owner declares `createTask`, its input and result, object binding, inner needs, permitted actions and default handler. | A button, command palette, desktop shortcut and agent can request the same action. Each request carries its real subject. |
| 3. Extend independently | History imports the generated Projects contract, adds its tab with its own `uses` and opens a menu on a history entry. A third plugin adds an action there. | Neither Projects nor the application shell needs an import, registration edit or release for either extension. |
| 4. Customize behavior | A team adds a `check` for its naming convention. A second extension can `observe` a successful task creation. A user may choose a replacement only where the owner allowed it. | The product capability still checks membership, valid transitions and write authority at the actual mutation. Observers cannot turn success into refusal. |
| 5. Change a running installation | A person reviews the affected consumers, new permissions and data implications of replacing History. The new version must render useful content before the UI reports adoption. | An old call can finish under the supported continuity policy. The user's draft, selection and unaffected siblings keep their rightful owners. |
| 6. Move to another project | The second project implements the same public meanings and supplies its own capability adapters. It admits the package, chooses layout and asks for its own permissions. | The same archive works where contracts match. Similar names alone never authorize an automatic mapping between unrelated product concepts. |

One important design choice concerns the default itself. Render the default
through the same item ordering and conflict rules as additions. Keep a
minimal application-owned recovery route to manage or disable extensions
even when contributed UI fails. If the user disables History, its dependent
menu disappears with a reason. Overview stays usable. If two plugins want to
replace Overview, keep the original visible until the user chooses. A failed
business action that may already have written data must never silently run
the default handler a second time.

### Which boundaries to open

Use a short design question for each coherent user-facing feature. **What
should another team be able to add or change without editing this feature?**
Record the answer next to the contract in the existing feature design. A
new document or runtime for every helper would get in the way.

| User intent | Existing mechanism | Boundary to retain |
| --- | --- | --- |
| Add a tab, a menu item, an inspector or a dashboard panel | A named `definePoint`, a typed input and `add`. Use `defineItem` for a particular item others may change. | Pass the smallest useful ID or immutable value. The owner chooses supported fields, order and the empty state. |
| Place content next to a meaningful built-in element | A declared spot and only the positions the owner supports. Start with before or after. | Keep the original element, focus and accessible name recoverable. Offer around or instead only with a tested fallback. |
| Veto an operation, transform its input, or implement an alternative | A typed `defineOperation` with an explicit subset of `check`, `wrap` and `replace`. | Protected invariants stay in the capability owner. An optional plugin check cannot be the only enforcement of a mandatory rule. |
| React to one successful operation | `observe` for that operation. | A failure is isolated. A durable external effect needs its own authorization, history and repeat policy. |
| Read current state or react to confirmed changes | The owner's read or watch contract, a declared need and a scoped subscription. | Owner-only writes. A draft belongs to the client. Use an event for independent reactions that must see each occurrence. |
| Change authentication, grants, canonical writes or publication authority | Keep the trusted owner. Offer narrow requests and filtered observations where useful. | No open replacement of the enforcement path. Keep business checks at the write even after a wrapper has run. |
| Refactor internal formatting, storage helpers or private layout | Keep it local. | Introduce a point only when its meaning can survive a redesign and another party could use it without private knowledge. |

The result should be **many meaningful places with very little work per
place**. Keep the number of independently managed lifetimes tied to
replaceable features. Twenty places in one coherent feature can share its
generation. A plugin that contributes to five places should be installed
once. Give each mount its own cleanup and each request its own authorization.
Do not require deployment of separate packages for built-in contributions.
A built-in feature that cannot be disabled should name the protected reason.
A feature that must restart should name the precise restart boundary and the
evidence still needed for live replacement.

### Remove repeated decisions from everyday development

| Surface | Write once | Derive or reuse | Keep explicit |
| --- | --- | --- | --- |
| Feature owner | Typed definitions in the owner's contract. | Kit generates the manifest, contract package, examples and a searchable description from those definitions. | Meaning, input/output, allowed actions, effect boundaries and safe fallback. |
| Plugin author | Contribution name, imported target, implementation and precise needs. | Use `kit create` to write ordinary source and infer types from the same values. `kit describe` shows available actions and a minimal example. | Per-contribution `uses`, restricted destinations and intentional migrations. |
| Application integrator | One composition root, the app's rights and concrete capabilities, storage and supported executors. | Reuse the Host for installation, conflict handling, publication coordination and recovery. Use the same client for built-in and installed views. | App-specific policy, presentation and trust limits. No production defaults that grant access. |
| Person or agent | Express a change against a named contract. | Use the same plan facts for explanation, preview, diagnostics and a trial. Include the owner, relevant ID, reason, safe next action and completeness. | An agent cannot approve itself. The person confirms growth, replacement and any return to older data. |

For a minimal tab the target is one added contribution and its view in the
extension project, zero edits to the target feature and zero hand-written
manifest rows. For an additional place in an application already using the
Host the target is one declaration and its use by the owner. A new place of an existing
kind should require no change to the Host package, React bridge or global list of
places. Add a new shared component kind only if an existing kind or an
application-owned special component cannot express the required semantics.

For discovery, extend the existing `kit describe` output with the owner,
supported actions, required input, example import and compatibility reason
where these can be derived. Show a concrete trail such as “Projects → tabs
→ History → entry menu → Pin”. Keep that trail a projection of declared
links. Filter runtime explanations by the viewer's rights. Never send a full
unfiltered graph to a page to let it decide what is visible. A truncated
description must say how to narrow the request. Keep the later `explain`
command a reader of these same facts.

### What a person or agent should see

Suppose a user asks an agent to “add a review action next to the task title
and stop incomplete tasks from being submitted”. There are two independent
extension needs. The agent can discover a permitted task title spot and a
submission operation that allows a check. It uses the minimum input for
each. The person sees one preview of the action, the check and the requested
access. The product still owns the final validity rules. Disabling this
plugin removes the optional organization rule while product invariants stay.

If the title offers only an adjacent position, propose that position and
explain the limit. If the operation has no check point, identify its owner
and propose an explicit contract change. Never fall back to a CSS selector,
an intercepted service or a hidden global callback. A point without an
installed contribution should still be discoverable from its contract.

In a future authoring surface, let an authorized developer inspect one
element or failed operation and see its point ID, owner, permitted actions,
input shape, current contribution, fallback and the import to use. Derive
this view from existing declarations and filtered Host facts. First make
the CLI and diagnostics answer the question. The visual inspector can
follow later without introducing a second catalog or changing the author
contract. Keep sensitive inputs, actual object contents and tokens out of
the description.

### What to reuse from existing systems

| Source | Transfer to this foundation | Limit of the comparison |
| --- | --- | --- |
| [VS Code contribution points](https://code.visualstudio.com/api/references/contribution-points) | Many kinds of extension can be discoverable from declarations. Generate the inventory from typed source. | EF should keep its one author route. A second hand-maintained manifest would duplicate it. |
| [Backstage extension inputs](https://backstage.io/docs/frontend-system/architecture/extensions/) | A child can contribute compatible output to a named parent input. Make nested placement visible in the plan. | Keep EF operations, state and explicit permissions. The application does not have to become a single UI tree. |
| [IntelliJ dynamic plugins](https://plugins.jetbrains.com/docs/intellij/dynamic-plugins.html) | Eligibility for live changes depends on the extension points and resources involved. State the supported replacement mode. | A live change to one qualified feature says nothing about another feature using a different executor. |
| [Kubernetes object identity](https://kubernetes.io/docs/concepts/overview/working-with-objects/names/) and [conditional updates](https://kubernetes.io/docs/reference/using-api/api-concepts/) | Distinguish another lifetime under the same name from an edit to this lifetime. Reject stale conditional changes. | Revisions alone do not establish whether an earlier attempt committed. |
| [AWS on safe retries](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) | Preserve the original intent and result together. A client repeating the same request must not repeat its effect. | LMU defines the actual EF publication protocol. A retry deadline cannot establish a result. |

These sources are design precedents. The [module communication catalog](https://github.com/agent-teams-ai/get-modular/blob/main/research/module-communication-2026-10/raw/practices/practices-catalog-v2.md)
and the accepted EF decisions still determine which patterns fit. No extra
framework, event bus or extension registry is needed.

### How much mechanism belongs on the common path

| Case | Minimum work on this path | Work that should disappear |
| --- | --- | --- |
| One built-in contribution | One feature declaration and the default contribution under its normal build. Expose the same descriptors to discovery. | A separate downloadable artifact, installer and update process per UI slot. |
| One additional plugin | Import the generated contract and contribute to the existing point. Keep the app's standard admission and grant checks. | Edits to the shell, a central source list, explicit manual registration with each consumer. |
| One field changed for one owner | Validate and conditionally save one settings record. | A transaction coordinator and cleanup bookkeeping on ordinary values. |
| One normal start of N eligible plugins | Walk one ordered selection until a real eligibility change. | One complete graph pass per successful start. |
| One ordinary code update | Use the qualified LMU operation. Reuse the set only when its persistent identity and overlap rules hold. | A data copy for a presentation-only change, user-written rollback orchestration or one runtime per point. |
| One page using the default web look | Bind the client and render its place. Use the platform's existing fallback for standard components. | A mandatory design system integration and a second copy of the policy that selected items. |

The first built-in row describes a source-level extension boundary. A product
which deliberately distributes a built-in as a managed artifact, as in E1,
must still admit and update that artifact. Neither route may bypass normal
authorization. Keep a single contribution model across both.

**Stop adding mechanisms when an existing owner can express the rule.**
Examples are one eligibility calculation before trying an incremental graph
engine, one conditional installation record before a general workflow
framework, and one save per owner before requiring transactions across records.
The stronger options become relevant only if the smaller design cannot
provide the required observation or guarantee. Where the smaller design is
unsafe, refuse that operation explicitly and keep its current state intact.

## Changes to the existing implementation

The locations below are relative to `packages/host/src/features` unless
another package is named. They are proposed edits, with acceptance outcomes
for the later implementation. C1–C11 refer to the observations above.

### Build the action plan once per change

In `actions/application/use-cases/refresh-actions.ts` the expression
`planActions` already resolves the contributions. The current sequence puts
the ready set in the area map before computing access facts. The planned
integration must keep those facts consistent with the executing operations.
The current `commands/application/use-cases/settle.ts` also changes runtime
membership before refreshing the plan. Do not infer that asynchronous work
across those calls is atomic.

1. In `commands` retain the current area change permit. Load one immutable
   listing with the relevant revisions, manifests, enabled flags and choices.
   Let `selectActive` produce one ordered result for the successful path.
   Use it for stopping unwanted entries and walking missing ones. Only a
   new failure or changed input invalidates it. Preserve the meaning of
   `waiting`, tie breaking and the reverse stop order.
2. In `actions` compute ready operations, aggregate effects, conflicts,
   idle deliveries and access facts from the same candidate plan before
   exposing it. Share a read-only revision through the existing declared
   ports. The relation graph and permission summary can explain those facts
   without recomputing policy. Keep the product's current rights and
   individual grants outside this cache.
3. Admit new work only when the execution and access facts refer to the
   same plan and the intended generation is available. During a transition
   hold or refuse affected admissions within their deadline. Preserve
   unaffected work. If refresh fails after publication, report degraded
   adoption, keep the changed entry closed and rebuild from the selected
   installation. Never silently run the old policy over new code.
4. Re-evaluate mutable rights on a real request, after a wrapper changes the
   input and at the protected effect as required. Use the existing
   `access/application/use-cases/decide.ts` as the decision owner. A plan
   revision identifies the contract seen by the caller. Authorization remains a separate decision.
   Release the change permit before notifying subscribers.

**What this removes.** Repeated successful graph passes in C9, independent
interpretations of who participates, and the temptation to add another
global registry. Keep one ephemeral plan per area plus whatever old work
actually holds. LMU selects a generation against the installation authority. No generic event bus,
persistent copy of the graph or new cache invalidation service is needed.

**Measure before doing more.** `read-area.ts` awaits manifest lookups one at
a time. First count reads per digest and deduplicate within a single listing.
If storage dominates, give `installations` bounded batching behind its
existing port. Preserve area boundaries, missing/corrupt results and a stable
order. If graph traversal dominates, replace repeated reachability with one
strongly connected component calculation. If repeated capability lookup
matters, index the declared capability list once per immutable revision.
Never cache an allow decision for the lifetime of that index.

### Make the Kit trust boundary explicit once

The first pipeline is shared by `check`, `pack`, `describe` and step examples.
The second is shared by archive consumers. Both should preserve one helpful
diagnostic at the point where evidence becomes invalid.

| Owner and current files | Proposed responsibility | Failure behavior |
| --- | --- | --- |
| Kit `authoring/process.ts` and `sandbox.ts`, C1–C2 | Separate build tools from processes that import author code. Give each role a minimal environment and explicit file, time and output budgets. Use the same policy for step examples. | Refuse an unsupported execution profile before evaluating code. Never silently downgrade an untrusted input to trusted local execution. |
| Kit `authoring/sandbox.ts` and `contracts/probe.ts`, C3 | Share process-result decoding. Require normal successful termination, bounded output and one complete report of the expected kind. Let each command validate its own closed payload. | Invalid or contradictory evidence gives a coded diagnostic, including malformed failure reports. A marker is framing only. |
| Kit `authoring/check.ts` and `output.ts`, C3 | Validate source identities against the project before bundling. Derive output names from checked declarations. Match steps to the parent build inventory and require present bytes before staging. | Stop before any untrusted destination is used. A legitimate missing bundle produces its original build diagnostic. Keep the final manifest read after step metadata is known. |
| EF core `features/package` plus Kit `contracts/archive.ts` and Host `packages/domain`, C10 | Centralize deterministic entry, inventory and metadata decisions. Check each header before a map can discard multiplicity. Keep parsers, IO and authority local. | Both readers explain the same structural refusal. Trust, authorization and installation remain separate decisions. |
| Kit `contracts/use.ts`, `manifest-file.ts` and packing output, C6 | Pick one reversible package identity from the existing canonical package name, version and where needed the content digest. Stage bytes in exclusively owned files. Publish a matching dependency only after the archive is available. | Immutable bytes may be reused. A conflicting file stays intact. Serialize edits to the same manifest or detect a changed base and retry from fresh content. Remove only files owned by this attempt. |

The [Node permission model](https://nodejs.org/api/permissions.html) is a
guard for cooperative code. It cannot establish the hostile execution profile.
Keep the [isolated execution decision](../open-decisions/OD-004-isolated-execution-of-plugins.md)
open and distinguish three routes in the help text. Reading inert package
metadata need not import author code. Local authoring can execute explicitly
trusted projects. Evaluating an unfamiliar project requires a separately
qualified boundary or a refusal. The same distinction applies to the real
Host used by `try`. Simulated HTTP answers alone provide no isolation.

**Dependency direction.** Archive semantics are specific to EF's package
format. Put only those pure rules beside `core/src/features/package/format.ts`.
Do not make Kit depend on Host or put tar and Node imports into core. Keep
private process decoding in Kit. Change the pinned browser export inventory
if the approved public surface changes. Avoid a new package solely for this
refactoring.

### Give settings one explicit save boundary

**Recommended first scope for C4 and C5.** One save changes one owner. Show a
personal section and a shared section with independent Save actions. Hide
empty sections. Keep address and token changes together when they
belong to that same owner. A change that crosses owners is rejected before
vault access or any write, even when submitted by a custom client. This
resolves the immediate integrity problem without making every storage
adapter implement multi-record transactions.

1. At the command boundary, derive owners from declarations and the
   authenticated subject. Check `host/manage` where needed. In
   `settings/application/use-cases/save.ts` validate the entire request,
   resolve destinations and compare the origins the person actually saw.
   Do not accept a caller-supplied owner or expand consent on their behalf.
2. Changing a shared destination warns that personal credentials bound to
   a different origin cannot be used. Preserve the check in `secret.ts`.
   No bulk rewriting of personal credentials. Each person explicitly
   provisions or confirms their own valid binding. Keep the existing
   behavior for a return to the exact previously approved origins unless
   the owner changes that policy.
3. Keep the active references and bounded pending cleanup information with
   the settings owner. For a new token, first persist an intent containing
   a fresh reference and an operation identity while the old value remains
   active. Then store the token in the vault. Conditionally publish the
   approved values and new reference, moving the replaced reference to
   pending deletion in the same record change. Ordinary saves without
   secrets need no extra intent round trip.
4. If a reply is lost, read the durable operation and selected references.
   A selected new reference survives. A definitively abandoned new reference
   or a retired old one is deleted idempotently. If a vault put can still
   complete, retain the obligation until it settles or the adapter fences
   it. A read error never proves that a reference is unused. Never persist
   the token, request values or credentials in recovery information.
5. Use one recovery path on open, subsequent save and removal. In
   `settings/application/use-cases/remove.ts` include active, staged and
   retired references. Keep the last cleanup record until removal is
   confirmed. Serialize conflicting mutations per owner, bound outstanding
   work and return a visible retryable state when capacity is exhausted.
   Reconciliation must not require an author to run another save.

**Future option.** If a real consumer needs one atomic Save across owners,
add a narrow conditional multi-record publication primitive under the same
settings use case. It would compare both revisions and select both new
records together. The vault still uses staged references. A backend without
that guarantee must refuse the combined command before side effects.
Reserve this requirement in P4a and I6. There is no need for an unused
adapter method, new public transaction abstraction or parallel API today.

### Tighten permission and history contracts without another policy layer

| Concern | Change in the current feature | Required outcome |
| --- | --- | --- |
| Access integration | In I6 keep `commands` responsible for caller identity, `questions` for the exact shown revision, `grants` for durable scope and `access` for the decision. Decode optional widening as a closed selection of permitted scope fields. Construct trusted fields explicitly. | The actor comes only from the authenticated request. A stale, malformed or excessive selection never broadens a grant. The existing I6 work needs its own review after integration. |
| C7 once grants | In `grants/domain/grant-list.ts` and `application/use-cases/use-once.ts` bind the first use conditionally to its root. Never purge a different live root merely because a grant is read or added. Remove the same assumption from capacity pruning. | Interleaved A, B, A preserves the first decision for A. Another root cannot reuse it. Revocation takes precedence even within A. |
| C7 lifetime | Let the existing owners of root calls and pending deliveries report terminal work through a narrow typed boundary. Account for admitted nested calls and retained event work before pruning. Restore pending roots from durable delivery facts on restart. | A returned outer call alone cannot authorize pruning. When ownership is unknown, do not convert a spent grant back to unused. Apply the explicit capacity limit and report pressure. |
| C8 activity listing | In `history/application/use-cases/list-activities.ts` select matching activity IDs by newest start, with a stable tie breaker. In the store contract use a cursor over time and ID and fetch matching finishes for those IDs. A filter that matches only a finish must still identify its activity. | Decisions and long-running activities cannot starve the page. Preserve `unknown` for a missing finish. Return a continuation or explicit incomplete status if the scan budget runs out. |
| C11 durable events | In `actions/application/records/events.ts` keep ownership of one pending write per record. Bound the caller wait separately from actual completion. Keep an interruptible wait outside the short record transition and retain the in-flight promise or a durable recovery obligation. | No duplicate listener call merely because persistence needs retry. A late result applies only to its exact record and expected revision. Closing reports unresolved work honestly. |

A history read optimization must preserve [ADR-0025](../decisions/0025-durable-plugin-needs-and-application-owned-permissions.md).
Keep the start recorded before an effect and avoid recording names, text,
secret material or payloads. Extend the existing query contract where needed.
Do not add an event store for every feature. Preserve the dedicated rules
that allow emergency disable and revocation during an audit outage.

## Amend the update and recovery plan before step 7

### S7 and D4. Give each fact one owner

Keep the [Host engine](../architecture/plugin-platform/contract-host-and-data.md#host-engine)
small at the point where an application connects. The app supplies one
authoritative storage implementation with explicit guarantees. EF owns
the installation record and its binding to the data set. LMU owns the live
operation. An application should never have to implement a second switch,
call counter or recovery loop for every plugin.

| Fact | Stable across | Must change or be invalidated on |
| --- | --- | --- |
| Plugin and contribution IDs | Compatible releases, ordering preferences, discovery | A change of meaning that needs a different contract |
| Installation identity | Enable, disable, update and rollback of one installation | Remove and reinstall, including a reinstall from the same bytes |
| Package digest | Identical immutable contents | Any different bytes. Never use it alone as a lifetime ID. |
| Running generation | Admitted work that still holds that generation | A fresh runtime lifetime, including restart or returning to earlier code |
| Storage revision and authority basis | No change to the relevant conditional facts | A conflicting write or changed eligibility. A revision must not repeat across deletion and recreation for an outstanding request. |
| Update attempt | Retries and lookup of that exact request | A different request, even for the same target version |
| Data set | Only a transition proven safe for shared data | A changed persistent state mapping or shape, or a retained branch that must be reconciled |
| Page connection and mount | Repeated notifications within that live context | Disconnect, invalidation, replacement or unmount |

The Host should derive these facts so authors can keep writing ordinary
contributions. Reuse existing identities wherever the lifetime matches. Put durable
installation identity and data lineage in S7. Generate ephemeral view and
connection references inside the Host. Do not put per-mount identifiers
in the manifest or make authors hand-write version counters.

### D4 and I7. One live switch and one recovery rule

Replace the “three lookups, stop, restart and infer success” rule with the
following decision table. The same rules apply to update and rollback with
a running plugin. A disabled installation uses the same conditional storage
contract without constructing a runtime just to change its record.

| Observation | Command result and next action | What stays protected |
| --- | --- | --- |
| Preparation failed before publication | Report start or migration failure, release the candidate through its owner and keep A selected. | Only remove staged data once no outstanding writer can touch it. |
| Authority refuses or rejects the exact request definitively | Explain the conflict, return a new preview where needed. | A remains selected unless another authorized transition has replaced it. |
| Publication commits | Read the actual receipt, align the active plan and enable B's schedules. Observe useful B output separately. | Keep A's admitted work and retained data until their owners release them. |
| Publication is unknown or the first reply never arrives | Bound the user wait, return a pending result with an operation reference, then inspect and reconcile the original handle. | Block conflicting changes and affected admissions while the authority is ambiguous. Keep both possible data sets and all unresolved obligations. |
| B committed but a contribution fails to become useful | Report degraded adoption and expose recovery. Rebuild the plan from the committed installation. | Never relabel the commit as a refusal or replay an effect as a fallback. |
| A has a delayed or failed finalizer | Report cleanup separately and retry through the existing owner where supported. | B can stay useful. A's disposer must not remove B's resources. |

**Concrete change to S7.** Use the existing installation record as the
conditional publication point. For the single-writer profile, reserve at
most one unresolved transition for a given installation. Bind the exact
request, source and target identities, expected authority basis, data set
references and enough room for its receipt. A reservation leaves the active
version and data unchanged. It must be durable before any operation that
could select the target. If a reservation changes the physical record
revision, derive the operation's basis consistently from that reserved state,
or keep the logical authority token separate. Never invalidate a request by
its own bookkeeping.

**Concrete change to D4.** The storage adapter must be able to commit the new
head, data pointer and exact original receipt together, or prove no commit.
Validate the expected head, relevant authorization basis, attempt and owner
at that write. Keep candidate callbacks outside storage transactions.
Serialize publication with synchronous admission at this boundary. Fence the
affected entry while a durable result and the local projection could disagree.
LMU still selects and retains work. One update does not need a second live
pointer in `commands`.

**Remove the waiting cycle in D4.** Rule 5 waits for the first publication
response before starting reconciliation. Case 4 also expects recovery when
that response never arrives. Begin observing the caller deadline alongside
the operation. When the deadline expires, hand the still-owned handle to
the existing recovery path even if the first response is still awaited.
Release the area command permit without exposing the uncertain plugin to
a conflicting mutation. Do not wait for the previous generation to finish
under that permit. If a pre-publication failure is already known, handle it
as such instead of manufacturing an unknown commit.

**Lost reply.** A matching terminal receipt answers the original lookup.
A missing receipt is inconclusive while the write could commit. Where the
storage contract permits it, a conditional rejection against the same
reservation can settle uncertainty. Either the publication wins and leaves
its committed receipt, or the rejection wins and prevents that exact late
publication. A lost response to either write is itself uncertain. If the
backend cannot establish the outcome, keep it pending and surface the
reason. A local timer or mutex cannot strengthen a storage guarantee.

**Restart and limits.** Recover the installation's unresolved request before
accepting conflicting work. Use the same durable identity and owner exclusion.
After a process dies, the new owner must rule out late writes by the old one.
Distinguish the active projection from the original receipt. Never evict an
unresolved outcome to make room for a fifth entry. Bound terminal retention
against the promised replay window and LMU limits. At capacity, explain
which operation still holds resources. I7 should distinguish `not-running`
from `capacity`. In particular, automatically stopping a healthy plugin on
capacity pressure defeats retained-work guarantees.

**What the app must prove.** State the conditional write, read consistency,
restart exclusion and late-completion guarantees in the storage contract and
the existing adapter conformance cases. Reuse the
[LMU authority cases and ownership guidance](https://github.com/agent-teams-ai/live-module-updates/blob/915ff4053907b6692166cbb692065cbc44ae0d3e/docs/architecture/cooperative-operation-usage.md#the-three-host-ports).
A generic EF adapter must show that its assumptions hold on the intended
backend. The qualified LMU PostgreSQL profile has its own prerequisites.
Passing an in-memory suite does not transfer those guarantees. If the current
revision-only storage port cannot express them, add the smallest required
conditional operation to the owning port before offering live replacement
on that backend. Do not emulate a transaction with independent writes.

### D2, D3 and D6. Choose the safe path mechanically

| Situation | Proposed decision | What the author sees |
| --- | --- | --- |
| Identical persistent state IDs, owners, keys, object bindings, schemas and step histories, with no retained branch to merge | The existing set can be shared when overlapping old and new work is safe. Recheck effects under current authorization. | An ordinary code-only update. |
| Added or removed persistent state, rename, compatible schema expansion or a retained branch | Use a fresh set, copy only mapped records, initialize new states and retain the previous snapshot. Bound old work before copying. | No manual migration for a compatible addition. The preview explains why copying is necessary. |
| Changed meaning or incompatible value shape | Run explicit named steps over frozen input, validate final outputs and compare with the released baseline. | A specific missing step or incompatible state is reported before publication. |
| Changed owner, object identity or key semantics | Refuse implicit transfer. Require a new state and an explicitly authorized transition if ever supported. | No implicit transfer from one person or object to another. |
| Same name returns after a release removed it | Treat it as a new state unless a supported explicit mapping preserves the intended meaning. | A new initial value. Never infer identity solely from an old storage key. |

The second row tightens D3's “every matched pair is equal” rule. In A,
`filters` is a personal list. B drops that state. C introduces `filters`
as another kind of data. Both transitions can have zero matched pairs.
Reusing the set would leave an old record reachable when the name returns.
An equality check over the complete persistent state inventory avoids the
problem without a registry of all past names. It costs a copy on uncommon
membership changes. D2 must keep session reset semantics explicit too.

Bind a state write to its admitted installation and data set. The current
`installations/application/use-cases/write-state.ts` re-reads the key under
a permit. A key comparison alone cannot detect a recreated installation.
Ensure that already issued writes settle or are fenced before exposing a
new set. A timed-out caller can still have unfinished code. Coordinate
with D4's hold, including schedules, nested calls of admitted roots and
in-flight storage. Never copy a value halfway through a permitted mutation.

**Rollback decision in D3.** Keep the accepted `madeFrom` shortcut. For a
record untouched since A → B, take the exact pre-update record. For a record
created or edited under B, use B's `down` in reverse order. A deleted record
stays deleted. If a required reverse step is one-way, refuse the preserving
choice for that data. Keep the explicit snapshot choice available with the
consequences shown. Run the same planner for preview and execution.

If a returned value already satisfies the old schema, preserve it exactly.
Otherwise project only fields that a closed old object cannot carry. Preserve
unknown fields of open objects. An [`anyOf` schema](https://json-schema.org/understanding-json-schema/reference/combining)
can admit more than one branch. If successful projections differ, stop with
the state and reason. Require an explicit reverse step or conscious snapshot
choice. Use a bounded projection budget and fail on exhaustion. Never guess
a preferred branch from declaration order or invent field values.

**A concrete round trip.** A stores a title. B adds tags. A record edited
under B keeps its complete B representation in `later` when returning to A.
If nobody edits it in A, the next compatible upgrade restores B's complete
record using its lineage. If A edits the title, follow the explicit D3 rule
that A's edited record wins. Tell the person before the next update when
newer-only data cannot be restored automatically. A record overwritten with
an equal value still counts as a write. Do not promise lossless merging of
two independent edits, and do not introduce an automatic field merge engine.

**Cleanup.** One reachability calculation in `installations` should account
for active, previous, later, archive, unresolved attempts and actual runtime
holds. Feed that calculation to manifest and data cleanup. Never delete
unconditionally from an exception handler using an old list of sets.
Ordinary cleanup can retry. Explicit object deletion or loss of access must
also invalidate retained paths so an old snapshot cannot silently restore
an object's data or grants. Use D2's existing cross-set object handling.
Keep the approved named up/down steps. Declarative rename/add/drop tooling
and data export stay deferred.

### I7, S8 and V1. One consent rule for all change commands

Extend the Host-retained preview mechanism from install to update and
rollback. Bind the preview to the connection or authenticated caller, area,
operation, installation identity, expected revision, source and target
digests, data choices, permission growth and affected contributions. Keep
a bounded number of previews. The page returns a reference and a permitted
choice. It cannot rewrite the preview.

Recalculate the relevant facts before mutation. Reject stale consent or a
choice that is no longer eligible. Recheck after draining if a write can
change eligibility. The final conditional publication still has to enforce
the same authority basis. A lost reply is looked up by attempt identity
rather than replayed using the preview. Keep disable and emergency revocation
available. A pending update must not undo either action when its reply arrives.

### I7b. Keep means keep

Change the proposed unconditional 30-day default in I7b and
[Plugin data](../architecture/plugin-platform/contract-host-and-data.md#plugin-data).
The portable default for **remove and keep data** is no automatic expiry.
An application may apply a visible retention rule when it has a real reason.
Show the resulting deadline before confirmation, store the absolute deadline
with the archive and display it when browsing kept data. A future default
change must never silently shorten an existing promise. A zero-day policy
must be presented as deletion.

Make disable, remove and keep, and delete distinct choices. Disable stops
work and retains data. Removal retires access, questions, grants and
secrets according to I6, even when ordinary data is kept. Confirm immediate
deletion separately. If a finite deadline exists, the cleanup job must
recheck the archive identity and that no live installation owns its contents
before deleting them. Resume interrupted cleanup safely. Cover expiry,
reinstall racing expiry, a changed retention policy and a failed vault
cleanup. Record space usage and let an authorized person explicitly prune
kept data. Storage cost is the tradeoff for avoiding silent expiry.
If quota pressure prevents safe retention, report it before a destructive
change and let an authorized user decide what to remove.

Reinstall always gets a new lifetime. Require informed selection before
reusing an archive, even when the plugin name matches. Show the known
origin and the change of identity. Never transfer grants or secret references
as part of data reuse. A newly packaged release still passes admission.

## Reduce the cost of adding views and tools

### S8 to I8c. Share behavior, leave presentation to the app

Keep [ADR-0026](../decisions/0026-plugin-interface-for-any-component-library.md).
A project can begin with the web defaults and replace individual component
implementations with its design system. The same plugin can supply a custom
layout. Keep React optional, Vue and ordinary DOM as independent integrations,
and step 8c in scope. A headless consumer has no reason to configure a page.

| Card | Contract edit to make first | Duplicate work it removes |
| --- | --- | --- |
| S8, V1 | Allocate increasing IDs only for new asks and watches. A stop references one existing ID in that connection. A late stop is harmless. Resolve cancellation versus completion once. | One protocol rule across transports. Never turn cancellation into a new command. |
| S8, V2, S9 | Issue one opaque reference per authorized view lifetime. Validate it for `callFrom`, `watchState` and `viewFile`. Resolve the contribution and allowed files on the Host. | All three requests use the same identity comparison. A handwritten plugin, version and path tuple cannot rebind an old view. |
| V2, V3 | Share one subscription for equal authorized topics in a connection. On explicit denial purge protected cached values immediately. On connection loss mark values stale and withhold protected data until the new subject and rights are known. | No separate permission cache per framework. A late response from an older connection cannot repopulate the current page. |
| V3, V4, W1 | Use an ordered choice of compatible views. Key immutable module bytes by digest and path. Give each rendered instance a distinct owner. Resolve a built-in implementation against its registered contribution and build identity. | Loading code once will not cause two views of the same plugin to share state or cleanup. |
| S9, W1 | Define the new input to `Mounted.update` explicitly, or bind it to a named current-value source. Prefer passing the next input once. On change remount only the affected view when required. | Resolve the current zero-argument signature versus the rule that consumes new input. Stop each mount exactly once, including one that resolves after timeout. |
| W2, W3 | Own drafts, focus and selection on the page. Correlate an acknowledged edit with a local revision and give a deliberate reset its own meaning. | One field behavior across the fallback, React, Vue and custom components. An equal value cannot be mistaken for both an old echo and an intentional reset. |
| Y1, Y2, I8c | Keep the application's original element, its position and focus restoration under the page owner. Use the existing choices and conflict rules for competing `instead` contributions. Dispose a nested place with the view that opened it. | No second ordering algorithm, global window manager for plugins or per-framework policy engine. |

**Lifecycle example.** History is visible twice on the page for two projects.
Both instances can use the same module bytes. Closing the first releases
its own topics and styles. Updating an unrelated plugin preserves both
inputs. Replacing History invalidates old view references even if the same
version returns. A late completion from the first mount must not close,
overwrite or focus the successor. If loading fails, keep independent items
usable. A failed spot returns the original application element. A repeated
placement cycle fails just that nested branch with an owner-readable reason.
Retain normal deep nesting and bound runaway work.

**Draft example.** The field starts empty. A person enters “a” and then “ab”.
An acknowledgement for the first edit must leave “ab” on screen. An explicit
reset after successful submission can clear the value it acknowledged. If a
newer edit exists, preserve it. Keep drafts local and key them to the area,
person, installation, contribution, logical object and field. Migrate a draft
across a compatible remount only after the new view is authorized and the
field still means the same thing. Do not transfer secrets or silently send an
old draft to a replacement author. On incompatible changes, warn before a
user-triggered switch and offer a deliberate recovery path where authorized.

**A hard limit.** An opaque view reference detects stale clients. Code sharing
a page can still interfere with that page. Keep the cooperative trust claim
explicit and leave hostile isolation to OD-004. Hiding a field in React or
using a shadow root cannot enforce access.

### Step 10. Make the shortest route teach the durable model

1. `describe` should answer “where can I attach, what does it receive, what
   may I do and what do I import?” from the generated contract. An example
   should require no deep imports or copied schema. A plugin adding a tab
   should not have to import React in its headless logic.
2. `use` should report the selected contract, source, immutable identity if
   available, dependency change and the next package-manager command.
   Repeating it against the same bytes should leave the project unchanged.
3. `check --against` should use the same `dataPlan` and compatibility rules
   as the Host. Report the state, incompatible change and smallest corrective
   action. Keep the distinction between a structural comparison and a person
   confirming that an unchanged schema now means something else.
4. For `try` use a closed tagged answer for each result. A returned list is
   a value. A refusal has a code. A sequence contains tagged answers and an
   explicit rule for exhaustion. This removes the ambiguity in K2b without
   adding a scripting language. Reconcile the 10 MB trial budget with the
   256 KB public answer limit by separating internal collection from public
   output. Bound collection while reading and mark omitted data explicitly.
5. `try --open` should show which extension supplied the current item, the
   most recent permission outcome and the visible result of an update.
   Confirm enough to distinguish a denied operation, a missing dependency
   and a failed view. Keep trial permissions and generated data inside the
   disposable Host. The command cannot authorize a real installation.

A person and an agent should get the same reason codes. For a denied task
creation, indicate the relevant operation and the permitted next action.
If the grant is missing, the person may choose to review the question. A
suspended request never restarts itself on consent. For an ambiguous earlier
effect, explain how to inspect its outcome before any intentional repeat.

## Delivery map and evidence for higher ratings

### Amend these documents and cards in order

This table connects the original findings to the proposed plan amendments.
The public plans in this draft incorporate the recommendations. The working
cards remain outside the public repository. Each implementation owner still
needs to demonstrate the outcome against the relevant revision.

| Delivery | Current implementation to revisit | Proposed change to plans and cards |
| --- | --- | --- |
| Author and artifact boundaries | Kit authoring, contracts, EF package rules, Host packages | In [author tools](../architecture/plugin-platform/author-and-agent-tools.md), [package format](../architecture/plugin-platform/manifest-package-and-catalog.md) and STEP-10, specify one report boundary, shared archive rules and execution profiles. Resolve C1–C3, C6 and C10. |
| Permissions and persistent records | `access`, `grants`, `questions`, `settings`, `history`, durable event records | In [permissions](../architecture/plugin-platform/needs-permissions-and-commands.md) and I6, P2a, P3a, P3b and P4a, define the trusted actor, active root, one-owner save, recovery and shutdown outcomes. Keep the known I6 integration work separate from this baseline. |
| Before S7, D4 and I7 | Installation revision and storage ports, `running` authority, `commands` | In [Host and data](../architecture/plugin-platform/contract-host-and-data.md), record one unresolved transition per installation, conditional outcomes, useful adoption, late completion and retention. Repair I7 scenario 9. Keep D5 notification only. |
| Before D2, D3 and D6 | Existing `defineStep`, schema comparison, state writes and removal | Compare the entire state inventory. Keep lineage, preview the exact data choice, define hold and cleanup boundaries, remove deferred export from current acceptance text and make expiry explicit. |
| Before S8 and S9 contracts freeze | Existing action plan, state guards, UI contract and generated views | In [interface and places](../architecture/plugin-platform/interface-and-places.md), V1–V4, W1–W3 and Y1–Y2, agree on view identity, late cleanup, stop IDs, input, draft and fallback semantics. Keep 8c and add the lifetime cases to I8a–I8c. |
| Before E4 and E5 | `settle`, activation selection, manifests, package eligibility | In [fixture budgets](../architecture/plugin-platform/fixtures-and-end-to-end.md#scale), separate installed, active, scheduled and connected counts. In STEP-11, block removal of `private` on unfinished E1–E4. Keep E6 independent authors and E7 publication separate. |

The changes with the widest reach are the storage guarantees and the
identity carried by a view. Agree on those two contracts before parallel
work starts relying on different interpretations. The Kit corrections,
one-owner settings flow, grant fix and successful-path graph change can be
reviewed independently. Keep revisions of accepted decisions immutable.
Where an adopted rule genuinely changes, take the successor decision through
the existing process.

### Evidence that would move each score to nine

These are proposed criteria for judging a later implementation. The
scorecard above remains the assessment of the reviewed snapshot. A score
of nine requires evidence from the relevant consumer path. A ten needs
repeated success under materially different conditions and a demonstrated
ability to evolve without transferring new obligations to every application.

| Criterion and current score | Evidence for nine |
| --- | --- |
| Code quality · 8 | Every boundary decodes external values before use. Invalid results, cancellation and late replies give stable outcomes. Every acquired resource has a visible owner and recovery path. |
| SOLID · 8 | Replacing a storage or UI adapter leaves plugin source and unrelated feature ports unchanged. A new kind of contribution does not require changing permission storage. |
| Clean Architecture · 8 | Domain decisions can be exercised with plain data. Time, process, IO and rendering stay in adapters. Public contracts expose no Effect runtime or concrete application service. |
| DDD · 8 | An installation, an attempt, a grant, a root activity and a view each have one owner and a stated lifetime. Interrupted transitions preserve their invariants. |
| DRY · 7 | The same archive, permission facts and migration pair produce the same structural judgment in all applicable readers. The five local key encoders share conformance examples without crossing feature boundaries. |
| Modularity · 9 | Preserve nine by adding a nested third-party contribution and replacing a built-in without editing the shell or restarting siblings. For ten, repeat in independently composed projects. |
| Organization rules · 8 | Every meaningful boundary has a declared dependency, documented update mode, responsible owner and applicable evidence. No hidden registry, second updater or unclassified composition root. |
| LMU alignment · 7 | A held A call, useful B, lost receipt, restart, late cleanup and authority pressure all behave correctly on the selected persistent profile. A new project supplies adapters and reuses that operation. |
| Consistency · 7 | Overview, current delivery cards, typed messages, examples and observable outcomes agree for cancellation, rollback, retention, update policy and publication prerequisites. |
| Author experience · 7 | E6 authors complete a useful plugin and a change from public types and tools alone. Record time to first result, corrections and misunderstood errors. Repeat with an independent agent using only the packaged contract. |
| Application experience · 6 | A second fixture with another UI and another store installs the same eligible plugin. Adding a point changes only its owning feature. No repeated switch, consent or client protocol code. |
| Safety · 4 | The integrated real access path enforces rights on every applicable surface. Kit and Host profiles state and demonstrate their limits. Strong isolation claims wait for a qualified OD-004 solution. |
| Scale · 5 | The declared E4 budgets hold for cold start, steady state, a wide change and a failure. Record tail behavior, reads, work retained and memory after repeated cycles. State which counts were actually running. |
| Application readiness · 4 | Complete the fixture, packed and release journey. Then, under the applicable adoption decision, demonstrate upgrade and recovery in a real target environment, including operational support for failures. |
| Reuse potential · 9 | Preserve nine by keeping the same plugin source across compatible adapters. For ten, demonstrate a real change of executor or UI with no application-wide rewrite and a documented migration for any intentional break. |

### Keep the cost of adoption visible

Use the existing E1–E6 work to compare the cost of the first and second
application. Keep the budgets already specified in the fixture plan.
Add the following observations to those journeys before considering new
infrastructure.

- **Cost per extension.** Count edits outside the contributing feature,
  hand-written declarations of the same fact, private imports and new
  application registration rows. For a supported third-party addition,
  the target is zero for each.
- **Cost per project.** Separate genuinely product-specific adapters from
  copied orchestration. Counting all lines together conceals repeated
  policy decisions. A second consumer should implement its own rights,
  storage and look, and inherit the same recovery behavior.
- **Cost at scale.** Start with 1,000 installed, 200 connected and 50 active.
  Run a separate scenario with 50 schedules and report actual running
  instances. Increase active instances in stages. Include a long chain,
  a wide fan-out, a disabled provider and an update affecting 100 dependants.
  Track graph selections, manifest reads, permission decisions, page traffic,
  scheduled work and retained generations alongside elapsed time.
- **Cost of change.** Repeat an update while a user types, a job runs and a
  grant is revoked. Observe useful behavior and independent cleanup. Count
  how many projects and plugins must change when one owner adds an optional
  field, evolves a stored value or replaces its component library.

The best simplifications remove repeated work from each new point, plugin
and application. Keep mechanisms that preserve intent through failure.
Defer a generalized transaction manager, automatic field merging, a second
renderer, cross-process writers and speculative caching until a concrete
consumer proves the need.
