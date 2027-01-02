---
id: architecture.plugin-integration-plan
type: architecture
status: proposed
owner: architecture
summary: Staged synthetic integration checks for plugin contracts, installed Hosts, live operations, and independent UI surfaces.
---

# Plugin integration checks

## Current execution

The current EF priority is the [local authoring plan](plugin-authoring.md): an
application-supplied plugin, an independently authored extension, visible
behavior and safe restoration. This document preserves the separate staged
integration checks. Static installation, joint end-to-end execution, native
live replacement, data migration, browser matrices and a second Host are
independent claims; finish and report each only when its inputs exist. The
[shared integration matrix](https://github.com/agent-teams-ai/.github/blob/main/docs/plans/modular-integration.md)
coordinates cross-repository outcomes. These checks supplement the existing
[EF delivery plan](../architecture/plugin-delivery-plan.md) and
[PR #166](https://github.com/agent-teams-ai/extension-foundation/pull/166); they
do not accept the PR's proposals or create another platform implementation.

Use purpose-built synthetic TEST fixtures, never copies of real applications.
Record exact source revisions, archive hashes, command, environment and observed
results. If the same unchanged code and archives already have an adequate
receipt, reuse it and test only the missing assertion. Package availability from
a registry is a separate claim from installation of exact local archives. A
failure blocks its specific boundary; continue unrelated checks. The historical
observations below were made against EF `78926ef95b1d43010e35e56cde8866566c834af1`
and Get Modular `f9b4a0e679505540c019cfe4a518c3af19698269`; verify all paths,
contracts, pins and behavior against the selected current revisions before use.

**Broad use.** Start P4.3 as soon as both applications have an installed
operation. Work on P4.1a and P4.1b in parallel. Add visible portability to
P4.3 when the first renderer works. Reuse the local authoring proof, the
shared package selection and the existing qualification record. Finish each
missing observation on its own boundary. No store, publication or live
update service is required for these static trials.

## P1. Establish the shared inputs

### P1.1 — Map the example to the selected delivery

After the baseline and consumer-standard review, reconcile the current delivery
ledger, the actual PR #166 head and diff, and existing handoffs. Record the
accepted source SHAs and artifact hashes, the responsible owner of each shared
change, and whether each requirement is proven on those bytes, prepared but
unproven, or missing a contract. Inspect the Host consumer profile and CMS pin,
Host and plugin-instance roots, running adapter, area commands, package exports,
versions and privacy. Compare pinned CMS bytes and current upstream, retaining
the reviewed delta, affected profiles, evidence and rejecting checks.

Check authority, compatibility, preparation and switch separately. An LMU
dependency does not prove live replacement: the historical `fixedPorts` profile
returned `updates-not-supported`. If handoff and source differ, return the file,
two revisions and observation to the owner; stop only that shared change. Deliver
one verified baseline to P1.2 and P2.1.

### P1.2 — Fix the fixture contract and owners

After P1.1 inspect the selected Notes, Notes contract, Acme Projects, Bob History
and Carol Rules fixtures. Start with the existing `create-task` input
`{ projectId: "p1", title: "abcd" }`: Projects calls `issues.create`; Notes
owns the SQLite write. Projects supplies Overview; History supplies a tab and
`entry-panels`; Carol already adds Risk, changes a label and extends task
creation. Reuse rather than reimplement the chain.

The historical `entry-panels` is a panel, not a menu. A third-author menu needs
its own admitted contract. A Notes task, plugin refresh state, Host activity and
application-owned canonical history are distinct facts: a timestamp or
diagnostic list is not `readHistory`. Record one shared set of inputs and expected
outputs. Assign contract shape to its owner and EF Core; local capability
binding to the Host adapter; permissions and retirement to I6/S7; live switch to
D4/I7; data and lineage to D2/D3/I7; installed views to S9/W1–W3/I8b; menus and
windows to Y1/Y2/I8c; independent application qualification to E1–E7. An absent
contract limits the corresponding result to its actual compile-only or
fixture-only boundary. No permissive provider, duplicate enum or cast may hide
it.

## P2. Contracts and narrow bindings

### P2.1 — Exact operation and point-contract pair

After P1.1, inspect the selected Core matcher and its public exports. Its
historical `schemaVersion: 2` carrier is an inert isolated matcher input;
`contributionsForBinding` filters already admitted rows. Neither loads code,
grants authority nor owns an instance lifetime. It is not a second author path.
Keep existing tests and add only missing cases:

| Matcher input | Required observation |
| --- | --- |
| Exact point r1, `add`, payload contract r2 | One immutable selected row |
| `observe` with an `add`-only contract | `unsupported-operation-contract`, zero payload validators |
| Operation absent from point | `unsupported-point-operation`, zero validators |
| Unknown required point or unsupported required revision | `unknown-required-point` or `unsupported-required-revision`, zero executable imports |
| Unknown optional contract | Omitted as `unknown-contract`, empty selection |
| Duplicate contribution identity | `duplicate-contribution-identity`, zero validators |
| Owner validator throws or returns a Promise | `invalid-owner-validator`, no accepted prefix |

Retain and mutate the original input after matching; verify a frozen result
against a separately written expected snapshot. Add negative type probes for the
wrong pair through existing contribution types; widened unknowns still require
runtime validation. The cross-operation input must reach the pair check and fail
there, not in unrelated setup. Return a reproducible failure to Core rather
than writing a consumer matcher.

### P2.2 — Bind admitted behavior to an explicit port

After P1.2 and P2.1, trace the actual selected installed manifest through schema
checks, admission and the explicitly bound local application capability. On the
historical baseline, `describeCapability` describes `projects.read` and
`issues.create`, `applicationCapabilities.run` maps IDs to product functions,
and the Host's capability module forwards admitted calls. The installed
`ManifestContribution` action/target route is distinct from the inert P2.1
carrier; do not assume an automatic bridge.

If the supported installed adapter uses that carrier, test correspondence of
point, operation, contract and contribution identities internally. Authors do
not enter revision numbers. Otherwise a test-only binding may accept admitted
metadata and one already selected narrow port; it must not accept a registry,
`get(id)`, executable payload or lifecycle control. This proves only the TEST
matcher; independently trace the supported manifest path for the installed
claim. Do not add a public bridge just to connect the exercises.

Use a declared GM descriptor and exact slot, with `FactoryDependencies` where
applicable. Reject unknown descriptors, incompatible revisions, missing
required slots and duplicate providers before any factory or protected effect.
Equal text in an external and GM ID does not select a binding. Verify a real
Notes write through the chosen port. On the installed route explicitly order
History before Overview and compare the returned items. Keep GM static `many`
separate from EF's dynamic active selection: prepare does not mutate the former;
refresh replaces a whole active set and admitted work keeps its prior snapshot.
No second resolver or registration from a factory. Deliver inputs and evidence
to P3.1 and P4.1; live replacement is not a dependency.

## P3. Installed behavior, live operation and data

### P3.1 — Independent installation without live replacement

After P2.2, use existing installed Notes process, package and SQLite scenarios.
Start a clean scenario directory with Projects only and its exact
`app/issues.create` grant. `p1` and `abcd` create exactly one row with title
`abcd` and project `p1`. Add the same History archive and then Carol with only
declared needs. Reuse the existing scenario assertions:

| Action | Expected result |
| --- | --- |
| Default task with Carol rule | `[Team] abcd`, exactly one SQLite row |
| Tabs and nested point | Overview, Log and Risk at their owned points. Use [P4.1a](#p41a--mount-an-installed-child-inside-one-open-view) to prove visible nesting. |
| Explicitly choose Carol replacement | `local-1`; SQLite row count unchanged |
| Disable History at current revision | Projects running; History disabled; dependent Carol waiting with that reason |
| Call Projects again | A new valid project record |

Use a valid positive call and a denied call through the same real capability;
the latter has the expected permission outcome and zero additional writes. Read
current installation revision before mutations. After remove-with-keep and
reinstall, reject old questions, revisions and sources. Restart the real child
process on the same data, verify flags, data and selected replacement, then
close Host and database and observe natural process exit. Kit trial with mocked
responses is author feedback, not this proof. No source alias, manually inserted
expected row, mocked Area or always-allow rights. This installed static result
can pass when live update is unsupported.

### P3.2 — Join the qualified native live transition

After P3.1 and the GM/LMU native Effect and selected-operation prerequisites,
accept the real D4/I7 Host API, compatibility decision, single operation handle,
authorized public status, write policy and exact selected archive identities.
If the chosen profile still returns `updates-not-supported`, retain the static
result and leave this row pending. A Promise-only path, disabled mode or refused
profile is not the native transition. Do not add Effect to an ordinary static
consumer merely to qualify this row.

Create two compatible installed Projects versions whose handlers visibly write
`A abcd` and `B abcd` for the same input, using distinct call identities. In a
profile allowing A to finish after B publishes, admit A and hold it at a
controlled barrier before its actual write; confirm the table is empty. Submit B
once through the sole update command, observe its actual commit and execute B.
Before releasing A, the table has only B; after release, one A and one B exist
and A used its retained dependencies. If policy refuses A's late write, assert
that refusal and exactly one B write, and prove retained work on an allowed read.
For a copying profile apply its required drain and busy behavior instead of
forcing concurrent publication.

Build C with a genuinely incompatible required use. It is refused by the
compatibility check before import or effect; B remains useful. Lose the response
after the real publication, reconcile the original handle and authorized status
without another submit or business call. The initial response remains unknown
even after the later status confirms commit. A stale view callback makes no new
protected effect; already admitted work follows the selected custody policy.
Hold cleanup A after the external wait ends: its owner and borrowed dependencies
stay alive until actual settlement. Then observe one physical release and the
native complete or debt report; retry only a settled debt through its owner.
Retain actual generation and attempt IDs, archive digests, SQLite effects and
native witnesses. A timeout or `Promise.race` is not settled cleanup.

### P3.3 — History data, reverse and lost reply

After P3.2 and a storage adapter with qualified conditional writes, use the
existing D2/D3/I7 and D6 mechanisms. Preserve installation identity and manually
specified before/after values. A named append-only step changes A
`{ title: "Keep", assignee: "ann" }` to B
`{ title: "Keep", assignees: ["ann"] }`; `up` and `down` preserve unknown
fields and the data owner declares reverse policy for multiple assignees.

Before update create `untouched`, `changed`, `deleted`; after B modify `changed`,
create `new` and delete `deleted`. On an explicitly reviewed rollback preserving
eligible edits, `untouched` uses its retained bytes without `down`; `changed` and
`new` use the declared reverse or a specific refusal; `deleted` remains absent.
A write of equal bytes is still a write and loses old lineage. Inspect actual
lineage rather than guessing from equality. A one-way `down` first refuses keeping
incompatible changes; only a separate explicit snapshot choice may restore the
old snapshot. Dropping and later reintroducing a named state starts its new
initial state rather than reviving an old hidden branch.

Inject a lost conditional-write reply after publication. Reconcile the original
operation and retain sets until the outcome is known; never rerun a conversion
on uncertainty. Compare Kit's static `check --against` warnings with this data
journey, but do not count them as executed migration or rollback. Deliver record
values, `down` counts and original outcome; if conditional storage is absent,
keep the live data claim pending.

### P3.4 — Optional Projects rename connector

After P2.2 and the qualified GM example and borrowed-store contracts, take the
actual public `renameProject`, `readHistory` and discriminated `kind` result.
The application connector maps the external contract to its explicit narrow
port; matching ID text does not bind it. The store creator remains its sole
lifetime owner and closes it after all borrowers. Installed extensions do not
import GM implementation modules.

With an authenticated session separate from command input, rename `p1` from
revision 1 to ` Second `: expect `applied`, trimmed `Second`, revision 2 and one
new history record. Repeating at revision 2 returns `unchanged` without another
record; revision 1 returns `revision-conflict` even for the current name.
Invalid name and forbidden calls change neither data nor history. For a selected
file profile verify persisted data from a fresh process. Disable the History
view, perform an allowed rename, verify it through the trusted application read,
and re-enable. If the view cannot read canonical history, mark that delivery
separately pending: refresh time or Host activity is not proof. This optional
connector does not gate the installed create-task journey.

### C3.3 — Open installed History with verified project access

This is the EF side of [GM C3.3](https://github.com/agent-teams-ai/get-modular/blob/main/docs/plans/modular-adoption/communication.md#c33--test-installed-history-through-host-admission).
It is required for the joint installed History claim, independent of the
optional P3.4 rename connector, native replacement and the full UI matrix.
Use the existing installed path from P2.2 and P3.1. Inspect the actual Bob
archive for the admitted history read. A tab declaration alone cannot supply
it. If absent, the point owner supplies the importable descriptor and the
plugin author builds a matching archive. Record the new digest. Keep the
installed result pending until that archive answers. This does not admit a
public SPI.

1. **Select the opening in the application.** Resolve the subject from the
   authenticated application session. Check access to the selected project and
   bind its narrow history read port before exposing the point. The application
   owns the project schema, policy and canonical store. A denied open yields
   no reference, no project context sent to Bob and zero history reads.
2. **Bind once in the Host.** Match the admitted point, operation and owner
   contract to the selected installation and plugin generation. Give Bob a
   typed reference for this opening only. The Host checks the caller, session
   and binding on use. The reference alone grants no access. Kit derives the
   type from the owner descriptor. Across isolation send only validated data,
   including an opaque reference if needed. Keep ports, callbacks and cleanup
   local. Never let a payload select another project or resolve an arbitrary
   service. Keep project semantics out of the shared Host and Kit. If opening
   is asynchronous, hold it before publication and close the requesting view.
   Completing the open must expose nothing and release its resources once.
3. **Protect both ends of an asynchronous read.** Check the live opening,
   generation and current permissions before entering the port and again at
   the last point before disclosure, including a cache hit or a queued reply.
   Revoking only project access invalidates the affected read bindings while
   leaving the views mounted and the plugin generation active. Assert zero
   view disposals. On view close, invalidate that opening before cleanup,
   detach its subscriptions and signal cancellation. Retain admitted work
   until it settles. Reject a saved callback before any new effect. Closing
   twice must not release a borrowed store or close another opening.
4. **Exercise distinct failures.** Run the [shared opening matrix](https://github.com/agent-teams-ai/.github/blob/main/docs/plans/modular-integration.md#distinguish-the-project-the-opening-and-the-plugin-generation)
   with the installed Bob archive. On a fresh run open the same project twice
   and another project once. Hold a reply, revoke the first project's grant
   for that subject, restore it **before** releasing the reply, then retry both
   old references. Expect zero late deliveries and zero new port calls from
   either old reference. A fresh opening succeeds and the other project stays
   usable. Separately, present a valid reference from a different session
   with the same project rights. Reject before the port and verify the original
   session can still use its own reference. Use explicit barriers in the TEST
   harness, never timing delays or public test switches. To isolate the Host
   check, hold a successful port result before dispatch to Bob. Verify its
   expected contents in the harness, revoke access and release the reply.
   Require the documented refusal or drop for that boundary. A failed query
   or a barrier before port entry cannot prove late delivery was suppressed.
5. **Prove the installed path.** The EF integrator runs one composition with
   GM's supplied public ports, expected complete histories and call observer.
   Match the responding archive to its digest. Compare both the trusted
   application read and Bob's delivered result with the expected history.
   Withhold that archive in a clean control run. The application read must
   still work and no Bob response may appear.
   A built-in view, fixture callback or direct store query cannot replace it.

Hand back one reproducible command with the source revisions, locked inputs,
archive digest, selected point and operation, runtime profile, observed
revisions, refusal reasons, call and delivery counts and final cleanup result.
Report missing Host operations to EF, missing portable reads or expectations
to GM, and missing grants to the fixture application. Reuse the existing
Host lifetime and [execution guidance](plugin-authoring.md#current-execution).
No new graph, project registry or LMU operation is needed for this check.

## P4. UI and portability

### P4.1 — Installed History in browser renderers

After P3.1, accept the actual I8b/S9/W1–W3 source, installed archive hashes,
loader and browser runner. A wire contract or built-in label alone does not
prove an installed view. Use the same Projects, History and Carol archives in
React, Vue and plain pages, and invoke a useful action through the real Host and
application read adapter. If History requires a changed archive, record its new
digest and repeat affected installed checks.

Type `a`, delay its acknowledgement, type `ab`, then deliver the old reply:
draft, cursor and focus remain at `ab`; current acknowledgement does not reset
it, while an explicit reset has a new identity. Change theme and disable a
neighbor during input: preserve the field and close the removed scope once.
Apply the declared incompatible-draft policy on subject or installation change.
Delay an initial mount past fallback, then release it: fallback stays useful and
the late mount closes once without modifying DOM. Reject skipped asset offsets,
duplicate chunks and stale source before module or stylesheet use; only complete
bytes with the expected digest may load.

For the full claim run all nine page/engine combinations across actual Chromium,
Firefox and WebKit. Record action, ordinary application read, late response,
close count, focus, selection and response codes for each. A clean run with
source bytes withheld must lose that view before import; inspect caches and
loader if it does not. A browser launch failure is not an isolation result.
Screenshots compare before/with/after on the same machine. Missing engines and
contracts remain pending; one supported surface can still prove the current
local milestone.

### P4.1a — Mount an installed child inside one open view

Start as soon as one installed Bob view works. This is the nested panel
case from [local authoring](plugin-authoring.md#3-independent-author-and-contribution-chain-b2b5-i6).
It does not depend on the full browser matrix, native menus, live replacement
or a catalog. The first target is a real React page with the installed Bob
and Carol files. Keep a headless contribution list and a simulated DOM result
as separate evidence.

**Who owns the decision.** Bob contributes a History tab to the Projects
point. Bob owns the typed `entryPanels` point. Carol imports that contract
and contributes Risk. The Host can serve this direct child only through the
specific open Bob view. Keep the existing root subscription restricted.
Bob's parent point belongs to Projects. That fact does not give Bob access
to other points owned by Projects. Carol gains no rights held by Bob.

1. **Reproduce the missing panel.** Inspect the selected manifests and
   installed entry files. Confirm Bob declares the panel point and Carol
   contributes to that exact point. With Carol enabled, prove the Host sees
   the contribution, then check whether the page actually mounts it inside
   Bob. Record which boundary first loses it. Do not manufacture a row in
   the renderer or load Carol from the application source tree.
2. **Authorize the subscription in the Host.** Resolve the caller's live
   opening using its authenticated session, area, selected installation,
   contribution and generation. Resolve the child point through the active
   manifest of the plugin that supplies that view. Check the exact owner,
   point kind, operation, contract and input before observing or listing
   children. Apply the existing selection and permission checks to each
   contributor. Reject a missing or ambiguous owner. A name prefix, matching
   schema, UI filter or caller-supplied plugin ID cannot prove ownership.
3. **Keep input and authority separate.** The fixture opens Bob with
   `{ projectId: "P7" }`. Bob renders its point with `{ entryId: "latest" }`.
   Carol receives only the validated child input. Keep project restrictions
   in the Host. Resolve child references and their allowed files, state and
   operations against the child contribution and its own permissions. Check
   the live parent chain before protected work and before delivery. Never
   reuse the root opening as Carol's call context. A panel with no declared
   calls must still render without acquiring a dummy capability.
4. **Reuse the existing lifetime.** Bind subscriptions and pending work to
   the opening in the existing Host scope. Two openings can share a source
   identity without sharing a subscription or a revocation decision. Use the
   existing scoped Effect path where it owns interruption and cleanup. Keep
   the public descriptor and renderer independent of the executor. Neither
   the application nor a renderer needs a second graph or permission table.
   Scope each child placement to its opening, point and instance. Two rows
   rendering the same point must not share input or disposal. When an opening
   retires, detach its subscriptions without waiting for an idle cache timer.
   A reconnect must not subscribe again for that opening.
5. **Check the actual view and its removal.** With Carol absent, Bob still
   works. Enable Carol and observe one `Risk of latest` inside the selected
   Bob view. Disable Carol and observe removal of her panel while Bob and
   unrelated siblings keep working. Restore her other changes as in P3.1.
   Enable Carol again and observe one fresh panel.
   Record the loaded file identities and mount and cleanup counts.

Run the following variations independently on the same installed inputs.
Use barriers in the TEST harness and capture the expected refusal or drop
at the specified boundary. An unrelated exception is a failed test.

| Change one fact | Required observation |
| --- | --- |
| Use another owner's point, a closed opening, a reference from another session, or an invalid child input. | No child subscription, asset delivery or mount. The valid sibling still works. |
| Open the same Bob tab twice for P7. Close the first while its child is mounting. | Revoke access to that subtree immediately. No late display. Dispose any late mount once. The second panel still works. |
| Hold a successful child reply in a fixture that declares a call. Close the parent, release the reply and invoke a saved callback. | No stale delivery or new effect. A fresh opening rejects the old reference. |
| Disable the parent generation with both views open. | Both child subscriptions detach. Stop new work first, settle admitted work, close descendants before releasing their parent and account for any failed cleanup. |
| Remove only the project read grant. | Apply C3.3 to data access. Do not treat this as a view close or transfer the revoked right to a child. |

**Observe physical completion.** Hold a child finalizer with a TEST barrier,
then close its parent twice. Both references must be unusable immediately.
While held, assert that the parent has not released the resource still used
by the child. Release the barrier and observe one child completion before
one parent release. A component unmount, a cancellation request or a timeout
cannot establish that ordering. Observe the actual owner of each cleanup.
The end of a Host request alone says nothing about a pending renderer mount.
If a close only signals cancellation, identify the missing completion
observation there. Keep that claim pending until it can be measured.

**Who can confirm release.** Revoke access immediately, independently of
the cleanup result. Prefer direct observation by the trusted resource owner.
If the plugin and the adapter share a renderer, a message available to both
cannot prove who finished cleanup. Test the smallest isolated owner path
only where direct observation is unavailable. A separate message name on
the same channel is insufficient. The trusted owner must observe actual
completion for the named resource, opening, generation and close attempt.
Forwarding the plugin's own report does not establish completion.

Hold the real finalizer. A plugin report, a prior attempt's reply, a timeout
or a disconnect must leave release pending with the owner and the sibling
usable. After actual completion, accept the matching result once. A repeated
result cannot free the resource twice or affect a reopened view. If the
profile cannot supply a trusted observation, report revocation and visible
removal separately and retain cleanup responsibility. Keep this experiment
independent of the installed panel test and the public author API.

For the first supported renderer, retain a failing control with the child
file withheld. Bob must remain usable and the child must not appear from
a fallback. For another renderer or the second synthetic Host, reuse the
same archives and Host contract. Keep application policy and composition
in their respective Hosts. Record any required product-specific workaround
as a gap before claiming reuse.

### P4.1b — Make the nested result independently verifiable

Use P4.1a as the behavioral specification. The Host owner supplies checks
at admission and revocation. The renderer owner observes the installed files,
actual mounts and cleanup. The TEST integrator joins those observations using
existing opening and generation identities. Keep the expected relationship
in the test independent of the production resolver.

1. Before opening anything, inspect the packed manifests and member hashes.
   Write down the expected parent contribution, point owner, child entry and
   allowed input. Verify the installed member used by the loader, then the
   actual placement inside Bob. A matching label elsewhere proves nothing.
2. Keep the normal `latest` case. For repeated rows use two valid, visibly
   different child inputs under the same open parent if the contract permits.
   Remove one row during its mount and restore it. Confirm the surviving row
   keeps its input, state and registration. The new placement rejects the old
   reference. If the existing fixture admits only one input, use a separate
   typed TEST fixture for the two-row case and label its result separately.
3. Record the order of subscribe, mount start, revoke, detach, late result,
   child completion and parent release for the relevant P4.1a cases. Use
   trusted observations and barriers. Compare with a useful sibling action
   while the first close is held. After settlement, compare subscriptions,
   open resources and outstanding finalizers to the initial counts. Report
   any retained work with its owner. A timeout alone cannot pass this check.
4. Reuse one set of scenario expectations across renderers. Keep file loading,
   UI actions and visible assertions specific to the tested adapter. No
   renderer may implement owner matching, infer a parent or approve a grant.
   A missing Host operation belongs to the Host owner. A missing descriptor
   belongs to its point owner and Kit consumes it directly.
5. Report installed visibility, immediate loss of access and confirmed cleanup
   separately. Preserve the failing control, artifact hashes, run target and
   observed ordering. Repeat only the affected cases on corrected bytes.
   Hand this same set to P4.3 without modifying either plugin for Workspace.

### P4.2 — Nested menus and native Electron window

After P4.1 and accepted Y1/Y2/I8c point, menu, window and input-authority
contracts, use installed archives and the actual desktop runner. Wrapping a
live field and removing the wrapper returns the same element with text and focus.
An `instead` view that fails before or after draw restores the default; two
conflicting replacements keep default until a user chooses. A real click opens
nested menus and a window; a protected question remains above them with its text
and focus. A timer or unrelated action is denied with the selected contract's
`no-user-action` result. Escape closes only the eligible top layer and restores
focus to a live owner or trusted management surface.

Hold a child mount while disabling its parent or closing its window. Descendants
close before parent, a late result closes without opening a new window, and one
disposer failure is retained as debt without suppressing other cleanup. An
ancestry cycle fails safely while independent branches using the same point work.
Repeat consequential cases in the real Electron renderer and qualified IPC
adapter, including a stale callback after close; a page reload alone proves
nothing about old callbacks. Close the application and retain native process,
window, source, pending-work and debt witnesses. Validate sender, method and
payload at IPC; no generic raw Node dispatch to the renderer. Keep native and
browser traces separate.

### P4.3 — Same archive in a second independent Host

Start with P2.2 and a working installed operation in each application.
A headless result may land first. Add P4.1a and P4.1b on the first supported
browser without waiting for other engines or native windows. Use the package
selection in the [shared procedure](https://github.com/agent-teams-ai/.github/blob/main/docs/plans/modular-integration.md).
The EF integrator owns the joined run. The two fixture owners keep independent
composition and independent checks of the application's data.

**P4.3a. Prepare two installations.**

1. Use Notes and Workspace in separate application processes with distinct
   roots, sessions, storage, subject policy, UI and close ownership. Record
   both process identities and storage locations using synthetic labels.
   Two pages, areas or connections of one process cannot prove this claim.
2. Build the owner contracts, SDK and selected plugins once. Save the
   immutable Acme, Bob and Carol archives and the exact descriptor and Host
   packages used. Include another independent author only when exercised.
   Record which versions and entries each consumer actually resolves.
3. Install in two clean directories outside producer workspaces. Use the
   same bytes for every shared artifact. Compare digests before installation
   and the selected installed entries afterwards. Keep each application's
   own lock and adapter dependencies. No linked sources, private imports,
   repacking for Workspace or resolution through another checkout.
4. Start both applications concurrently. Confirm each process reads its own
   initial data through an independent application read. Use overlapping
   local project IDs with distinguishable records. Establish expected values
   before the plugin call. Compare the actual installed point order with
   the owner declaration and explicit application ordering.

**P4.3b. Prove a useful effect, refusal and independent close.**

1. Select the same supported public operation in both applications. For a
   shared task command reuse P3.1 with the default rule, without selecting
   the replacement. Expect exactly one new local record per allowed call.
   For a shared Projects rename use P3.4 and its actual revision and history
   expectations. A read-only join can prove reading and refusal. Keep the
   write claim open until both support the same real command.
2. Call A, inspect both stores, then call B and inspect both again. Check
   actual payloads, revision changes and owner call counts. Deny B at the
   selected boundary, repeat with an otherwise valid fresh request and
   require the specific refusal and zero additional writes. A separate A
   call must still succeed. Restore B through its normal policy path.
3. On a real renderer show the installed Bob and Carol views in both
   applications. Check application data through the appropriate read path.
   The same `Risk of latest` label in both views cannot prove isolation.
   Hold an A reply, close its opening and release the reply. Confirm no
   stale display or action in A and a fresh successful read in B.
4. Disable History in A, check the dependent state from P3.1 and keep B
   usable. Shut down A and await its process and owned resource settlement
   while B serves another request. Restart A on its own state. Check the
   saved user choice and data, reject stale references and enable History
   again. Require one fresh contribution per placement. Close both cleanly.
5. In a separate copy substitute one incompatible required owner contract.
   Predict the refusal from the installed admission contract and require zero
   protected effects. Use a P2.1 code only if that matcher actually runs.
   Restore the original locked inputs and rerun the affected action. If the
   mismatch fails at build time, record that boundary and keep runtime
   refusal separate.

**P4.3c. Review the cost of the second application.**

Compare the actual imports and the changes needed from an empty second
composition. List the files, manual edits, missing instructions, time to
first working call and workarounds. Storage, policy, binding application
ports, layout and presentation may differ. A copied owner schema, lifecycle
coordinator, permission matcher, SDK generator or renderer resolver is a
reuse failure. Identify its single owner, consume the supported entry from
both Hosts and repeat the affected case. Do not share policy just to reduce
the line count. Check that neither application imports its peer or plugin
internals and that the plugin imports neither application implementation.
Use a rejecting dependency test or an isolated build with the forbidden
source absent. Keep shared TEST assertions outside application code.

**P4.3d. Bound the adoption claim.**

Record the actual number of installed packages, active contributions,
simultaneous openings and repeated open and close cycles separately. Reuse
the [delivery plan](../architecture/plugin-delivery-plan.md) P1.5 limits and
qualified planner results. For an additional concurrency claim, choose
the workload, baseline and resource budget before execution. Repeat an
allowed action, denial and a close under that load. Record observed latency,
peak resources where measured, leftover subscriptions and the first limit.
Stop on a wrong result, lost cleanup ownership or exceeded limit. Separate
catalog rows, GM graph size and active plugin execution. Only the measured
profile qualifies. Leave larger tiers open without delaying the static pair.

Return distinct results for installed read, write, browser placement,
revocation, cleanup and reuse. Attach P3.2 and P3.3 only when claiming live
or data support. A static pass establishes TEST portability for these inputs.
Product onboarding, stable SPI admission and marketplace work remain separate.

### P4.4 — A third author uses the public menu contract

After P2.2 and P4.1, obtain the accepted History menu point, input, permission
and action contract from Y2 and its owner. If absent, independently exercise the
existing panel and a `createTask.check`, report panel-only evidence and leave the
menu row pending. Do not rename Risk or invent another menu API.

Give a clean author only the actual plugin and contract archives, Kit commands
and a task to add an entry action. The author uses the supported describe, use,
check and pack flow; a changed local contract must produce the supported
`contract-outdated` refusal and check must not silently regenerate it. The
contribution takes an immutable entry ID and calls an allowed command port;
application-owned code retains the write. In the real Host, a click produces one
allowed effect, a denial produces zero writes, and a business refusal produces no
success notification. Disable the third plugin and retain useful base views;
disable History and observe the dependent waiting state. Re-enable and reject an
old click handler. Explicitly order multiple menu contributions and choose a
conflicting replacement through the supported Host; do not derive expected order
from install order or the implementation under test.

Record first useful display, manual synchronization, changed files and the first
unclear diagnostic. A private-helper dependency means assisted success until the
public instructions are corrected and that exercise repeated. When P4.3 exists,
install the same third-author bytes in the independent Host; verify hashes and
that Projects source was unchanged.

## Deferred card ownership and order

These identifiers route follow-up work to its mechanism owner; they are not a
claim of implementation, release or current staffing. Refresh actual source,
accepted contracts and evidence at handoff. Existing supported behavior should
be reused rather than rebuilt.

| Order and cards | Owner and handoff |
| --- | --- |
| S0, A1–A4, B1–B5, F1, I1 | EF Core, Kit and Host: shared types, manifest and SDK, package and instance lifecycle, calls and contribution planning; synthetic Notes establishes the base. A3/B4 and the local authoring plan carry the current narrow gaps. |
| S6 → P2a–P2d, P3a–P3b, P4a–P4c → I6 | EF Host access, questions, naming, object lifecycle, activity, events, settings, secrets and network owners; integrate with real rights and effect observations. I6 does not by itself prove hostile-code containment. |
| S7 → D1–D4 and D6 → I7 | EF data and Host owners provide schemas, retained sets, impact, migration and application authority; LMU owns the qualified cooperative switch. I7 integrates reviewed operation, recovery and keep/delete semantics. D6 is static author feedback. P3.2–P3.3 qualify the exercised joint path. |
| D5 | EF update-discovery owner may later announce a newer version. A hint grants no installation or rollback consent. No discovery or background delivery assignment is implied now. |
| S8, S8-INSTANCE → V1–V4 → I8a | EF Host connection, view lifetime and presentation owners deliver explicit contracts, clients and a desktop fixture. The application owns UI policy and its management surface. P4.2 is separate native evidence. |
| S9 → W1–W3 → I8b | EF installed-view and presentation owners deliver admitted bytes, DOM and framework adapters. P4.1 tests real mounted views and engines. |
| Y1, Y2, STEP-8c / I8c | EF UI owners provide spots, nested places, windows and user-action authority after the view seams. P4.2 and P4.4 consume the accepted contracts; a panel does not establish a menu. |
| STEP-10 / K2c and Kit author tools | EF Kit owner provides supported author feedback and installed package flow. The local authoring exercise uses only what the selected version actually supports; optional tooling is not a new required ceremony. |
| E1–E7, STEP-11 | Independent fixture and qualification owners validate separately wired Hosts, platform matrices and release prerequisites. P4.3 supplies bounded TEST evidence; publication and marketplace work remain deferred. |
| R0, R1, X1–X3 | Respective package and tooling owners maintain package decisions, checked artifacts and Effect testing. Version-specific publication instructions are historical inputs, not current release authorization; refresh their exact identities and qualified status before future work. |

For any dynamic Host lifetime, consider the Get Modular lifecycle-kernel candidate
and native `@get-modular/effect` adapter against the actual resource, interruption
and typed-failure needs. Keep a single resource owner; use neither a second
lifecycle manager nor a duplicate update coordinator. Product authorization,
storage, physical cleanup and recovery remain with the application Host.
