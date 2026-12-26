---
id: research.plugin-platform-readiness-review-2026-12-26
type: research
status: active
owner: architecture
summary: Assesses plugin Host and kit readiness, live updates, data safety and scale, with proposed remedies and acceptance scenarios.
---

# Plugin Platform Readiness Review 2026-12-26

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
11. Those working notes have no immutable public revision here. Each card
reference below includes the rule being reviewed. Later card decisions take
precedence over older plan text for this comparison. No proposed change below
alters an accepted decision, qualifies a profile or implements a fix.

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

There are five P1 findings in current code and four in the proposed
contracts. Start with the [code findings](#p1-findings-in-the-current-code)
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
destination. If one atomic Save is required, stage both records behind one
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

The two design choices with the greatest effect on future adapters are how
a coupled settings change commits and how an uncertain publication recovers.
The smallest initial scope is to refuse unsupported coupled writes up front
and keep an uncertain publication pending until its owner can prove the
outcome. Neither choice requires replacing the plugin author model.
