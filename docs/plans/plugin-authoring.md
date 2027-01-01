---
id: architecture.plugin-authoring-plan
type: architecture
status: proposed
owner: architecture
summary: Execution plan for local plugin authorship, independent extensions, and their qualified Host and UI paths.
---

# Local plugin authoring execution plan

## Current execution

**Outcome.** An application author writes a feature as a plugin beside a synthetic
TEST application. An independent author uses only public contracts and tools to
extend it locally. A user sees the result, makes any required choice, and can
disable the extension to restore eligible behavior. The base application keeps
its data, authority, and recovery responsibilities.

**Scope.** Core, Kit, and Host integrate existing mechanisms through the supported
local package path. Prove both application-supplied and independently authored
plugins, typed owner descriptors, contribution dispatch, permissions, and one
visible UI path. Use purpose-built synthetic TEST projects only. A locally built
archive is not automatically trusted, and a trusted built-in view does not
admit the plugin or authorize its code.

**Baseline and authority.** This plan starts from EF main
`3fde10e579fc1ea6f563d6487a1a282b32c5d73f`; refresh source, dependency pins and
open work before implementing. The [delivery ledger](../architecture/plugin-delivery-plan.md)
owns existing evidence and completion status. The [platform plan](../architecture/plugin-platform/README.md)
and [PR #166](https://github.com/agent-teams-ai/extension-foundation/pull/166)
contain separate proposals; neither this plan nor an open PR accepts a new
architecture. Follow accepted ADRs, including [ADR-0024](../decisions/0024-shared-plugin-host-and-six-actions.md),
and reconcile any changed contract by a successor rather than altering accepted
bytes. [OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md)
retains unresolved runtime and SPI choices. The [shared work map](https://github.com/agent-teams-ai/.github/blob/main/docs/plans/modular-architecture.md)
identifies the cross-repository owners.

**Already available.** Reuse the Core contribution contracts, Kit package and
contract generation, Host, Notes fixture, existing local sources and tests as
actually present in the selected revision. The [package route](../../packages/README.md#authoring-and-qualification-route)
and [fixture evidence](../architecture/plugin-delivery-plan.md#fixture-and-ui-evidence-2026-11-24)
state their qualified limits. A trial, a type probe, an installed archive and a
visible window each establish different facts. None by itself establishes public
SPI admission or product adoption.

**Order.** Pin a working base and one Host (I1); close the first public SDK gap
(A3); run independent local authorship and existing contribution scenarios
(B3–B4, I6); prove UI customization and, separately, independently supplied view
loading (I8a–I8b). The Document advisory collection is a bounded parallel
integration when its application-owned point is available (B4). Finish narrow
blockers on these paths before expanding scope.

**Reuse across applications.** Once the first installed action works, hand
the original artifacts and owner inputs to [P4.3](plugin-integration.md#p43--same-archive-in-a-second-independent-host).
Run the independent application and nested view checks in parallel. Record
the actual second application changes and any copied logic before claiming
the author workflow transfers. Keep the first author trial usable on its own.

**External dependencies.** Get Modular owns neutral composition, contracts,
resources and its Consumer Module Standard. LMU owns the qualified cooperative
update operation. The application owns schemas, object checks, permissions,
durable writes, presentation, and recovery. EF owns portable extension
contracts, package generation, admission and Host integration; do not duplicate
a graph compiler, update coordinator or product policy. Before changing a
composition boundary, compare the consumer's pinned standard with current
upstream, record the reviewed delta and retained evidence, and update the
relevant profiles and rejecting checks. Keep adoption pending until complete.
Evaluate `@get-modular/effect` for scoped resources, typed errors and
interruption; use the existing Host lifetime owner, keep browser clients and
portable contracts independent of the executor, and do not create a second
owner for a resource. Consider the lifecycle-kernel candidate only for a
qualified dynamic Host that must revoke generations while retaining in-flight
work; static composition does not require it.

**Stop condition.** Close this increment only when the independent package and
supported application path demonstrate allowed behavior, refusal, visible change,
explicit selection where required, disable and restoration with the acceptance
evidence below. Record exact source and package identities and each unsupported
mode. Publishing, a marketplace, catalog operations, background updates, and
expanded migration campaigns are deferred. They are not prerequisites for local
authoring.

The [staged integration checks](plugin-integration.md) retain the separate P1–P4
contracts, independent Host, live, data and broader UI qualification.

## 1. One synthetic application and one Host (I1, F1)

1. Select and record compatible Core, Kit, Host and Notes inputs. Use the existing
   local build and package source with ordinary admission, rather than calling
   handlers directly or adding a permissive grant. Start Acme Projects and Bob
   History through the same application root. Verify original Overview and
   History labels, an ordinary task, and its write count. Keep baseline and
   changed data separate.
2. The application owns `issues.create`, object authorization and the single
   durable write; Projects owns its public `projectTabs`, `overviewTab` and
   `createTask` descriptors. History owns `historyTab` and `entryPanels`. The
   public contracts must not require their implementations. Do not introduce
   product-specific branches into Core or Host.
3. Change one plugin implementation detail and rebuild by the ordinary local
   path. A fresh TEST run observes it without downstream contract edits or a
   registry release. Source bytes paired with an old snapshot fail closed; this
   demonstrates a rebuild, not hot replacement.
4. Retain one root and storage authority. Verify close and interruption release
   scopes, after-close calls fail, concurrent mutations respect revisions, and
   a changed package between review and install is refused. Existing active
   calls and new admissions follow the selected Host generation policy; do not
   infer either from the plugin ID alone.

## 2. Public typed owner contracts (A1–A4, especially A3)

Core and Kit own the authoring path. From a public owner contract, preserve each
actual external descriptor's package, public entry, export and member path,
kind, identity, selected version and immutable package identity. Preserve each
use's binding, restriction and optionality independently. Resolve against the
actual declared export; never guess an export from an ID, require handwritten
schema copies or maintain a second binding list. Missing, ambiguous, conflicting
or cyclic references fail with the owning operation and actionable location.

Generate runtime imports and declarations from the same versioned, deterministic
inputs. Declare direct public contract dependencies in the SDK; plugin archives
must not acquire implementation, Host, UI or storage dependencies. A check is
read-only; explicit regeneration repairs drift. Do not silently reinterpret old
inputs or erase supported dependencies. If generation input changes require a
contract decision, update its schema, reader, compatibility and migration under
a successor ADR. Read-only state must not expose a writer, private settings,
defaults, secrets or extra capabilities.

Acceptance uses two distinct observations:

- The owner compares source descriptors with generated JavaScript and types,
  including two uses with different bindings, nested exports, optional and
  restricted uses, and a separate typed collection. Generate twice from the
  same inputs and compare bytes. Change a binding: drift is detected without
  writing, then explicit regeneration restores parity.
- An independent consumer outside workspace resolution installs the actual SDK
  and declared dependency closure. Record resolved JS and declaration paths.
  On the minimum and pinned TypeScript versions with `skipLibCheck: false`,
  valid inputs infer the result; wrong input, undeclared calls and foreign writes
  fail at the intended boundary. Exercise the installed runtime reader with a
  deliberate invalid input too. A module-resolution error or a cast is not a
  successful negative test. Record static limitations separately from runtime
  schema enforcement.

Bind application calls to the owner's typed descriptor and verify compatible
selected operation, input and result at the real Host path. A same-ID
incompatible replacement or revoked binding is refused before provider entry;
an admitted call retains its original lifetime under Host policy. Do not replay
an uncertain write. Record zero effects on refusal and a fresh compatible call.

## 3. Independent author and contribution chain (B2–B5, I6)

Give a clean author only the task, supported tools, public contract packages and
normal feedback command. Ask for a separate local plugin that changes History
to Journal, keeps the original action, and adds a useful rule around task
creation. Do not provide implementation sources or let the author edit the
application, another plugin, private state or grants. Record the first missing
instruction or unhelpful diagnostic; if internal help was required, report an
assisted result and repeat the independent claim with a fresh author.

Use existing Kit checks and packing as supported by the selected revision. Trust
flags apply only to an author-owned reviewed TEST source. Install through the
normal Host admission path with Carol absent. Observe Journal, the original
neighbor and action, the rule exactly once, and restoration after disabling the
independent plugin. No hard-coded allowlist of plugin IDs.

Then reuse existing Carol scenarios to establish the wider chain:

- Bob opens `entryPanels`; Carol contributes a Risk panel without editing Bob.
  A visible claim requires actually opening the supported view.
- Carol changes an allowed History title, wraps task creation and checks the
  resulting input. A valid call reaches the original handler exactly once; a
  refused input produces no write. The wrapper cannot acquire new capabilities.
- A replacement is offered but the original remains active until the user
  explicitly chooses it. The replacement runs once, without a second original
  write. Clearing the choice or disabling the extension restores the eligible
  default. Unambiguous additions do not need a spurious manual choice.
- Conflicting unequal field changes preserve the original until an explicit
  supported choice; removing a chosen contribution recomputes from remaining
  eligible contributions. Check opposite installation order. A forbidden change
  is refused at the earliest supported boundary and a runtime refusal is observed
  separately where applicable; types alone do not prove enforcement.
- Disable Carol while the base remains: title and operation restore, its nested
  contribution disappears, and a retained old callback cannot perform a new
  protected effect. Previously committed user data remains.

I6 must check the trusted actor and reviewed question revision after async
rights decisions; only one competing answer may commit. Grants derive from
current permissions, not caller-supplied broadened fields. A denied recipient
receives no protected data; pair refusal with a positive control and effect count
on the same admitted path. Disable and revoke remain possible if history fails.
Reinstalling the same ID must not inherit the old lifetime's grants, questions
or secrets. Same-process execution is not proof of hostile-code containment.

## 4. Application-owned advisory collection (B4, A3)

The synthetic Document application owns the point, input and finding schemas,
explicit order, built-in check, draft revision and display. EF owns typed
descriptors, generation, admission and dispatch. First demonstrate the point
and built-in result with no external plugin installed. Two independently
revocable plugins may contribute, but neither may claim the application identity.
Disabling both leaves the built-in rule and save working. If the existing Host
only admits points owned by installed plugins, identify or implement the
supported application declaration route; do not inject fake manifests or build a
second dispatcher. Reconcile any changed action vocabulary with accepted ADRs.

Capture the admitted ordered selection once per request. Validate input before
disclosure and authorize each recipient; retain its source and position. Execute
under the existing deadline and concurrency budget. Empty success, finding,
invalid result, denial, timeout and failure remain distinct; a failed reviewer
cannot erase a valid sibling or yield a falsely clean result. Never translate a
finding into a veto or grant storage or save authority merely to review.

Use controlled barriers to revoke a queued reviewer, withdraw rights after an
answer, replace a reviewer, edit the draft, start a later review and close the
point. Recheck authorization after waits and at the final handoff. Discard only
an affected contributor's stale result; an obsolete point or request invalidates
the whole result. A replacement joins only a subsequent request. A late handler
cannot update the display or block an independent save, and its admitted work
is retained until settlement and cleaned up once. Count starts, deliveries,
writes and settlements; include a negative control that exposes the stale-result
race. A data-only collection does not qualify an installed view.

## 5. Visible behavior and independent views (S8–S9, V1–V4, W1–W3, I8a–I8b)

Start with one supported renderer. Show the original label and base action,
activate the independently authored metadata change, observe Journal in the
running UI, execute an allowed backend action and a refusal, then disable and
restore. Preserve an observable UI assertion and the exact loader used. A
headless list is not visible UI evidence.

A separately supplied view is a different claim. Admit and load its actual local
file through a supported path; observe its origin, mount, action, nested display
where applicable, revocation and closed lifetime. A built-in view rendering a
changed label does not establish this. If the selected loader accepts built-ins
only, leave independent view loading open and fix the narrow local path without
adding a store or loose-code evaluator. Never put an untrusted user's file in a
trusted built-in list to pass the test.

For a desktop claim use the actual Electron window, one Node Host and isolated
page transport. For browser claims record the actual target and engine; an
independent view test observes stale callbacks after revocation, removes
protected data and prevents late mounts or effects. Keep application UI and
ordinary drafts usable through failures, preserve focus where applicable, and
never replay an uncertain mutation. The broader three-platform desktop and
three-engine, multi-framework matrix remains separate qualification work; a
single supported target does not close it.

## Evidence and handoff

Record the selected source revisions and actual archive identities, public
imports and dependency closure, minimal commands, observed baseline, change,
choice, refusal, effect counts, disable and restoration. Tie each observation
to its executed boundary and environment. Run the existing focused Core, Kit,
Host and Notes checks for changed paths, followed by the repository's required
architecture and full gates; retain failures and exact outstanding cases. Do not
claim installed, UI, runtime isolation or public-release support from a narrower
trial. Give each missing contract to its owner and continue independent work.

I7 and D1–D6 retain the separate future update, data migration, rollback and
recovery qualification. An update proposal must bind the exact reviewed choice
and immutable target; a stale revision or changed choice is refused. Lost replies
are reconciled with the original operation rather than replayed. This milestone
does not activate an update campaign or silently claim those scenarios pass.
