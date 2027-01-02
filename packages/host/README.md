# @extension-foundation/host

The shared plugin Host of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md).
The Host composes its features through Get Modular's native Effect adapter. Applications provide
storage, files, capabilities, rights, history and secrets; the Host owns installation and execution.
Live replacement remains unavailable until the running adapter and its consuming profile qualify it.
The package is published as an intermediate `0.x` library under
[ADR-0033](../../docs/decisions/0033-intermediate-public-release-of-host-and-kit.md); it is not
admitted into a production application.

`openHost` builds the shared Get Modular and native Effect graph. An application
supplies storage, plugin files, capabilities, rights, history and secrets; `oneOwner`
is the ready rights adapter for a personal application. Public Host and Area methods
return Promises. Feature ports use native Effect scopes internally.

The `./testing` entry exports the memory storage, history and secret adapters and
the existing adapter conformance checks.

Applications that have a complete operation descriptor may call `area.callTyped(operation, input, by)`.
The Host checks the descriptor's canonical input and output schemas against the exact captured
live operation before authorizing it, and validates the result against that schema. This checks
shape compatibility; the current Host owns permission, object policy and the operation's needs.
Bound needs are not operation descriptors and cannot use this method. `area.call` remains available to callers using an operation ID and JSON.

## Disposable headless trials

`@extension-foundation/host/trial` exports `runTrial` for an explicitly trusted local
project. The author-facing route is [Kit's headless trial](../kit/README.md#trying-a-packaged-plugin-without-an-application).
It reads exact plugin archives through the real Host package reader, installs them
only in fresh disposable memory, and uses `oneOwner`, real permission commands,
real calls, history and lifecycle cleanup. HTTP uses only validated plan responses.
An absent network answer refuses instead of reaching the production transport.

The same root has explicit narrow `network-send` and `schedule-source` inputs. The
production facade supplies the normal Node exchange and schedule loop. The trial
supplies a plan exchange and either a scoped one-tick source for default runs or
the normal loop under a test clock for explicit `after` steps. The fixed grid
never overlaps runs or catches up intervals missed while a run is in flight. A
collapsed advance can skip those repetitions; natural step-by-step scenarios
confirm actual completion before advancing again. Each tick still uses
the existing background admission, identity, history and cleanup. Test-clock code
lives only in the trial entry; `openHost` has no public clock or mock option.

This outer fixture adapter is recorded in the Host consumer profile. It is not a
new module graph, grant authority, update switch or resource lifetime owner. Native
`@get-modular/effect` remains the existing executor. The optional lifecycle kernel
adds no needed trial mechanism: LMU and the Host already own plugin generations and
cleanup. Declared ports follow the communication catalog's A1, C1, C2, C11 and E1
patterns; pure plan/report helpers remain static functions.

Trial responses contain no Effect types. Session permissions are explicit simulated
approvals in disposable storage; ask mode grants nothing, and operations are never
replayed automatically after refusal. Cooperative project execution is not hostile
code containment. See [the current consumer profile](../../architecture/host-consumer-profile.json)
for the retained standard pin and exact fixture qualification scope.

## Conditional installation storage

Reserve the exact installation attempt before staging manifest or package bytes: bytes
without that durable owner can be collected. After migration, observe the slot again;
`stageClaim` changes its physical condition. A claimed stage proves admission, and an
interrupted stage does not establish completion. Manifest cleanup runs through the
existing area maintenance owner, including an area without active installations;
its retryable debt does not rewrite the selected operation receipt.

`PluginStorage.installationSlots` is required. Its `claim` admits exactly one Host owner for the
storage profile. A repeated claim, including through another adapter over the same Notes ORM,
fails. `session` borrows that existing owner and may be read repeatedly; it never acquires another
owner. Get Modular/Effect releases the Host's borrowed storage scope. The Notes application retains
its physical database lock until `closeDatabase` finishes.

An installation has distinct installation, generation, selected-head revision, data-set and logical
basis identities. The numeric record revision tracks physical writes. A reservation preserves its
source basis and allocates a fresh successor basis; successful publication selects that successor,
including removal to vacancy. Reinstallation allocates a new installation lifetime and initial set.
The canonical slot also retains an owner-issued domain identity and a monotone generation sequence, including while vacant. The next generation ID comes from `nextGenerationId(slot)`. Reservation consumes that sequence in its selection CAS, even if later rejected; pruning and uninstall never reset it, and exhaustion refuses before effects. Retained generation identities are rejected before acceptance. The actual initial LMU generation uses the persisted domain, generation and head identities, including when
the same artifact digest is started again.

A slot remains after removal. Its vacant form can retain an outstanding operation or a historical
result without exposing an active installation. `observe` returns a non-repeating condition;
`compare` checks that condition and the exclusive writer at the mutation boundary. Conditions are
nonempty strings of at most 128 UTF-16 code units. Numeric revisions of other records never repeat
across removal and recreation. Their ordinary absence condition alone does not establish an
installation lifetime guard.

`reserve` binds one exact proposed selection and request before effects. `complete` can select only
that proposal and its matching receipt. A bounded SHA-256 binding preserves the original submitted
payload identity for replay without retaining another full proposal in each historical receipt.
The replay promise lasts 24 hours from acceptance, with at most 1,000 outcomes including one pending
reservation, a 16 KiB request limit and a 1 MiB aggregate slot budget including mutation metadata.
Both terminal outcomes are projected before acceptance. Every later mutation retaining a pending
operation preserves that room. Optional policy growth may be refused; emergency disable retains
room for its eventual rejection. Capacity pressure never silently evicts an owed outcome.

Business reservation and publication use `reserveAdmitted` and `completeAdmitted` with a required
readonly authorization callback. The existing canonical owner acquires key custody, rereads and
validates the exact transition, then supplies detached, deeply frozen `AdmissionFacts` containing
its key, operation binding, installation lifetime and selection request. The callback runs immediately
before the same conditional storage write and has a five-second Effect Clock budget. Its typed
error and required services are preserved; timeout returns `AdmissionDenied` without a write. It
must only check current rights, never mutate or reenter custody. This check does not make separately
owned ACL changes atomic with storage. Exact historical replay and rejection of an already accepted
attempt do not repeat business authorization. The raw methods belong to trusted technical owner
paths; I7/D4 business facets expose the admitted methods and cannot offer raw publication as recovery.

This uses the existing native `@get-modular/effect` scope and installation custody. The narrow shared
option remains the native Effect clock, typed effect and scoped serialization, with dependencies
flowing inward through the callback contract. Rights policy and canonical storage remain in the Host;
the roughly 60-line owner delta adds no shared runtime, graph node, registry or lifetime owner.
Consumer-profile pin migration and joint I7/D4 execution remain part of the integration delivery;
source tests alone do not qualify adoption.

A missing or expired result proves neither failure nor non-execution. Status is an observation,
not permission to retry, a grant, proof of useful runtime adoption or proof of cleanup. The command
owner remains responsible for authorization, retained data and recovery choreography. In particular,
`status: "removed"` reports that the removal selection committed; its `cleanup: "not-established"`
does not claim that archive or state deletion has settled. Cleanup may complete after that receipt or
remain a retryable maintenance debt, so a caller that needs physical deletion must observe it separately.

## Adapter profiles

The Notes TEST adapter uses MikroORM conditional mutations and an exclusive lock held by a dedicated
connection of the same SQLite driver. Profile paths are canonicalized. `withDatabase` tracks actual
admitted ORM work; closing stops admission, drains that work, closes the application ORM and only
then releases the lock. A caller timeout cannot transfer ownership. Every Notes adapter participating
in that profile must use the same admission/drain wrapper; qualification of the whole Host requires
those integrations as well as the installation-storage checks.

Memory storage is a process-local TEST profile, not durable storage. Keep a `createMemoryStorageBacking`
when testing reopen, then create a fresh `createMemoryStorage(backing)` adapter for the next Host.
A released adapter remains fenced. Two live owners over one backing are refused. Restart fixtures
must not reuse a released adapter or weaken fencing to simulate a new process.

State-set, archive, version-change and switching contracts identify the next owners. Their contracts
alone do not register providers or qualify live publication, migration, retained-data cleanup or a
product deployment. See the [platform plan](../../docs/architecture/plugin-platform/README.md).

Staging claims are one-time facts in the same pending reservation. The data owner calls
`claimStage` inside its existing shared custody before any target mutation. A repeated or uncertain
claim refuses further staging, including after restart; partial data must not be cleared and reused.
Claiming a stage does not establish that migration completed. Publication rereads the changed slot condition.

## Activity history and one-time grants

`area.history(filter, limit, manager)` returns an `ActivityPage` with
`activities`, `partial` and an optional `next` cursor. Migrate array readers
to `page.activities`. Commands, History and PluginHistory composition contracts
use revision 2; a revision 1 consumer is incompatible. Pass `page.next` as
`filter.cursor` with the same
plugin, object and time filter to continue. A cursor belongs to one area and
filter. The limit, from 1 to 1,000, bounds scanned starts; a partial page may
contain no matches and still return a cursor that advances the scan.

Starts are ordered by descending start time, then descending activity ID.
Finishes join by activity before filtering, including a match found only on
the finish. Decisions are read separately and cannot hide starts. A fresh
query observes a finish appended after an earlier page; pagination is not a
snapshot. A missing finish remains running or unknown, never a retry permit.
History remains manager-only and the pre-effect audit requirement is unchanged.

Application `PluginHistory` adapters must implement `scan` as well as the raw
`query` operation. `scan` returns bounded activity lines, `partial` and a
continuation cursor even when filtering finds no activity. Run the exported
`historyChecks` against each adapter. The memory adapter and Notes SQLite
adapter share these cases; the SQLite scan reads bounded starts and joins their
finishes without adding an index or changing stored line bytes.

A one-time grant is conditionally bound to its first Host-issued root. Another
root or an unrelated addition cannot remove it. Each admission confirms the
stored revision, including reuse by the same root, so an acknowledged revocation
wins over a stale read. Replay identities survive revocation and restart;
previous-session grants do not regain authority.

The per-plugin capacity of 2,000 bounds active grants and unfinished claim
identities. It does not bound the number of completed requests over the Host's
lifetime. A question records that its addition completed before retiring its
claim identity and removing the question. Retrying an applied question cannot
add consent again after revocation. Actual storage writes remain owned after
an interrupted observer; subsequent writers wait outside the existing permit
for those writes to settle and reread the authoritative revision. Terminal
failures remain observable, including a lost reply to an applied marker.

The `root-lifetime` module is the former Actions root owner, shared by Actions,
Calls and Running through declared required slots. Its opaque lease identity
belongs to actual Host admission; matching a root string is not proof of
lineage. Retained native work, nested calls and delivery reservations keep the
root alive. Final release synchronously excludes further retains, then Grants
conditionally removes that root's spent grants from the records it used. A
failed retirement remains a debt. The owner reports live borrowed work and
pending retirement at close; Actions separately reports the actual persistence
custody of durable deliveries. A timeout, disconnect or cancelled waiter is
never settlement evidence.

On restart, Actions restores all pending delivery roots before recovery can
prune spent grants. Recovery borrows the existing installation session's
exclusive-owner proof; it acquires no second session. Corrupt or incomplete
restoration never authorizes an orphan sweep. Questions separately restores
unfinished claim identities under its existing lock. Ambiguous old claims are
quarantined rather than reissued, and previous-session authority stays absent.

Native `@get-modular/effect` owns construction and scoped execution. Get Modular
resources describe physical module scope; LMU and its lifecycle kernel own
generation admission and native in-flight leases. The Host root owner adds only
product cascade/delivery identity and durable retirement policy. It does not
manage plugin generations or replace those owners. The root contract uses
revision 4, Actions revision 8 and Grants revision 6; composition rejects older
shapes. The required native root port joins acknowledgements enlisted before the
original retirement dispatch. Actions awaits that same work before its root snapshot;
it neither retries retirement nor waits active invocation or durable delivery leases.
The existing Commands close observer remains bounded while its original cleanup task
retains the dependencies. InstanceFactory and PluginPorts revision 4 carry a required scoped
lifetime in the Host-private invocation envelope and nested-call port. The
native invoker supplies a retained child; plugin-instance borrows it through
actual completion. It never enters Cause, plugin input, the SDK context or a
wire message. A stale or closed proof cannot start plugin or nested Host work.
The factory also captures its installationId before any file or settings await.
Plugin settings reads require that exact lifetime; nested calls carry it through
Calls to Network secret lookup. A missing binding refuses before secret lookup
or transport. Reinstalling the same digest never replaces a retained caller's
expected installation with the current key. Settings owns the comparison after
custody acquisition. Access carries the same identity through settings-dependent
limits, including an HTTP request with no secret. Look-ahead uses the captured
installation projection supplied with its prepared action facts; an actual
caller never falls back to those facts when its own binding is missing. A new
installation identity revokes a same-manifest action policy before publication.
A checked view call carries its checked installationId to Calls as well.
Explicit current management reads remain separate from
these required bound plugin inputs. Capabilities, ApplicationCapabilities
and Network use revision 2; Access uses revision 6 and Running uses revision 6.
Focused root, writer and actual Host nested/delivery tests accompany
these boundaries. Qualification still requires their execution on the joined
Host, native runtime and durable storage profile.

## Settings and vault retirement

A save changes one owner record. Save shared and personal settings separately;
a mixed request is refused before any settings write or vault put. A same-owner
save publishes all entered secrets together against the snapshot revision. The
person confirms normalized destinations again when changing a token's binding.
Management consumers use `PluginSettings.review(key, subject, owner)` and
`saveReviewed(key, subject, edit)`. The form's `expected` includes installation
identity/revision and owner revision; a personal form also carries the shared
address revision. A stale form is refused before cleanup, intent or put, without
retrying against the latest values. Missing installation identity makes review
unavailable. The older values-only read remains the plugin read facet. Existing
management command and page adapters must adopt this reviewed route before
claiming stale-form protection.

Secret reads recheck the current binding and effective origins after the vault
read. Explicit `null` removes a setting or secret.

Vault adapters must implement the revised `SecretStore` contract. References are
opaque, immutable and never reused. `remove(ref)` is an idempotent terminal fence:
a late or already-running `put(ref, value)` cannot restore a retired secret,
including after reopening the adapter. `remove(ref, "settled")` permits physical
purging only after publication is closed and every put of that reference has
acknowledged completion. The Host uses this mode for ordinary rotation. Existing
adapters that delete a row without excluding a late put must migrate before use.

The settings owner persists fresh-reference intents before put and retirement
obligations with publication. Failed deletion remains discoverable and a later
read, save or removal resumes bounded cleanup. A losing writer cannot replace the
winner, and a lost reply never authorizes deleting a possibly active binding.
The owner reserves capacity for at most 128 active, fresh and retired references
before writing a secret; exhaustion refuses the save.

The in-memory and Notes SQLite adapters implement terminal fences. Notes uses an
empty sealed-value row as opaque fence metadata; even an empty raw secret has
ciphertext framing and is distinct from this marker. Normal acknowledged
rotation deletes its old row. Each unresolved put can leave one opaque fence;
these fences retain no secret bytes and cannot be purged without proof that no
put can arrive. This failure-only metadata growth remains an adapter limit.

Settings keys include the installation identity as well as area, plugin and owner.
Reads and writes borrow the existing installation custody `share` scope; retirement
uses that owner's exclusive `change` scope. A fresh installation starts with a
fresh namespace and never inherits closed records or secret bindings.

`saveAdmitted(key, subject, write, authorize)` is the management integration port.
Its trusted callback runs after custody acquisition and snapshot validation, before
fresh-reference intent or put. The callback is not page data. Existing queue and
current application rights still determine admission; this is not a transactional
revocation lease. A reviewed write also compares its expected installation identity.

`retire(key, { installationId, what })` targets exactly the caller-approved old
lifetime, including after vacancy. `secrets` closes publication and fences its
references while retaining ordinary settings. `all` clears values too and physically
purges closed owner records only after that lifetime is no longer current. Cleanup
failure retains the record for retry. The removal/archive owner supplies reviewed
identity and policy and removes its archive only after retirement succeeds.

Historical fixture records without an installation namespace are preserved and are
not implicitly adopted. Reusing those databases requires an explicit identity-bound
migration. Installed removal/reuse and shared-route qualification remain pending
the combined integration evidence; no cross-Host profile is claimed.

Settings admission compares the captured installation revision as well as its lifetime,
including on the legacy management route. A personal edit cannot become shared during
custody wait without a new target and authority decision. The existing canonical
`pending.binding.action === "remove"` refuses new settings work, including an absent
person owner, after custody. Exact-lifetime retirement and cleanup remain available.
Runtime plugin/network input ports require the captured installation identity;
trusted management reads may explicitly select the current installation.

## Browser client bundle

The client bundle test measures the complete client entry with every runtime
public export and all actual dependencies in one minified ES2024 browser ESM
output. It records the exact gzip byte count and rejects external dependencies,
missing exports, Effect, TypeBox, React and Node runtime imports.

The test reports the gzip byte count without a size threshold. The dependency
and completeness checks remain blocking.

Client close revokes callbacks, topics and calls immediately. A transport close
that throws is reported as `transport-close-failed`; the client stops reconnecting
and retains that transport under the same native resource owner. Incomplete
cleanup is reported through `reportError` as `client/cleanup`. Calling client
close again explicitly retries that owner's cleanup; there is no background
cleanup retry loop. Revocation alone does not establish physical release.

Native physical capture fixes one deadline from the same Effect Clock before root
acquisition or authorization. It fences effect dispatch, and does not prove bounded
observation of `RootLifetime.open`: restoration may wait for its existing owner.
Caller timeout never establishes lease release. Acquisition must not race away a
late lease; bounded root observation belongs inside that owner before allocation.

Public close reports are bounded observations. Native delivery finalization instead joins the
original delivery-scope close promise without an observation deadline. Its storage dependency
stays acquired until admitted persistence settles; timing out a public observer never releases
that dependency. This uses the native `@get-modular/effect` owner scopes and their dependency
order, with no extra cleanup owner or polling loop.
Rejected staged targets carry cleanup provenance in the same canonical installation slot. Only the
owner can derive `{attemptId, installationId, data, digest}` from an admitted `stageClaimed` pending
record and persist it atomically with rejection. Shared source/current/previous/later/archive data
is excluded. The raw historical receipt is unchanged. Before reservation, terminal capacity includes
this possible obligation; existing obligations never expire or disappear during outcome pruning.
At most 1,000 obligations fit a slot, additionally bounded by its existing aggregate byte budget.

Internal cold/daily maintenance uses `StateSets.pendingCleanup(area)` then
`cleanupRejected(key, target)`. Caller key and target facts are captured before queuing custody; after exact identity validation,
the owner passes one detached frozen canonical request through protection, deletion, emptiness
and acknowledgment. Fresh exact provenance and current, archived, pending, runtime and
staging protection are checked under existing key custody. Only that exact data-set prefix is
retired. The same canonical owner acknowledges after actual settlement and independently verifies
physical emptiness before its conditional write. Lost rejection, deletion or acknowledgment replies
leave replayable facts or an already completed no-op; the original receipt never changes. Manifest
GC holds the digest until acknowledgment and is separate maintenance after key release. Discovery
refuses over 10,000 owner rows; retirement refuses over 100,000 target rows and yields every 64.
The existing storage list is unpaged; bounds apply after that adapter fetch, with typed retry/refusal
rather than partial success. No second runtime, cleanup journal or scheduler is introduced.

Physical orphan discovery cannot authorize cleanup: legacy Keep removal can leave user data without
an archive. Those unmarked rows stay untouched. Broad physical `keysWithData` discovery is excluded
from this delivery. I7 maintenance must use only the exact durable obligations, even with zero active
installations, and surface protection or unavailable-storage refusals as cleanup debt.

Explicit state deletion is scoped to the reviewed durable archive's exact `data` set, installation
identity, deletion intent and archive revision. A fresh owner check under key custody rejects stale
or missing archives, new active owners, pending publication and holds on the approved set. Internal
live-state reset can enumerate only the selected installation's canonical current/previous/later
sets. Neither route uses a whole-plugin prefix or infers ownership from unmarked physical rows.
Legacy Keep data from other lifetimes remains untouched, including on retry after archive removal.

Rejected cleanup requires a trusted `before` callback: `StateSets.cleanupRejected(key, target, before)`.
Under the same canonical cleanup owner it first passes a borrowed frozen `{key, target, check}`
witness to the settings owner. `check` fails after the callback's owner scope closes. The settings
owner checks it before every actual mutation, retires only pristine same-claim fresh unselected
namespace rows, and preserves/refuses ambiguous edits. Ordinary updates retaining the current
installation namespace require a settings no-op. State retirement and independent physical-empty
verification follow; the canonical obligation is acknowledged last. Unknown settings outcomes
retain the obligation. No nested same-key acquisition or public unguarded settings purge is allowed.
Business maintenance must bind this callback to H2; data-only internal fixtures supply an explicit
no-op. Every settings transfer must follow actual fresh `StateSets.stage`, even for a same-plan
copy, so the existing persisted claim proves rejection cleanup provenance before settings effects.

### Explicit reuse of archived ordinary settings

`settings.reuse(key, request, authorize)` is an internal I7 operation, not a plugin
capability. The request names the original operation, exact archived installation
and revision, and fresh target installation. The one installation custody owner
must observe a vacant slot and that exact pending install. D3 must finish its
one-time fresh data stage first. The owner re-reads the undeleting archive and
validates every ordinary setting against the target manifest before any copy.
The trusted post-wait callback receives only actual archive/operation metadata;
I7 owns the reviewed choice grammar and current authorization.

The transfer writes only empty, unselected destination owner records. It copies
neither secret bindings nor grants. Schema or owner changes require a new explicit
decision; they are not guessed. The archived records remain recoverable. Each copy
records its exact operation and source revision, so the same pending request can
resume after partial failure or a lost reply without overwriting foreign or edited
values. A completed/selected operation is inspected through the canonical operation
result rather than replaying transfer into an active namespace.

`discardReuse(witness)` borrows D2's active canonical rejected-cleanup callback. It
checks the witness before every removal and removes only pristine copies for that
exact operation. It never reacquires custody or acknowledges the obligation. Active
installation settings and unrelated attempts remain protected; unknown ownership
fails and keeps the cleanup obligation. D2 then cleans the staged data and records
its acknowledgement last. No background service or second journal is introduced.

The StateSets capability is revision 2. Its provider and every required slot share that descriptor;
revision 1 cannot bind to the combined-cleanup consumer, even though TypeScript structurally accepts
an older two-argument method. The rejecting composition test pins the literal revision-2 token and
rejects an explicitly bound revision-1 provider before any factory or cleanup executes. There is no
compatibility shim: consumers must bind the required settings callback when upgrading.

Installation use cases keep one operation per entry: archive get/list/put/remove, selection resume
and state resolution have distinct files. Immutable manifest persistence remains a feature-local
record helper; the archive facade is feature-local composition wiring for the same capability and
custody. These files add no graph nodes, lifetime owners or CAS routes. The TEST-only
`readStoredInstallation` adapter is exported through `./testing`: it returns the actual raw stored
record without materializing a vacancy, inventing a condition or waiting on runtime observation.
The blocked-observation publication counterexample uses that read-only testing surface.

The PluginStates read capability is revision 2. Only the actual persisted-state validator can produce
`StateCorrupt {target}`; it carries no stored value. The read owner rechecks the same installation,
data set, physical state key and custody admission after a malformed snapshot before exposing that
tag. It does not hold shared custody across an indefinitely delayed state read. Missing, mismatched,
stale or invalid bindings retain `InvalidValue`; write and watch retain their existing error protocol.
The guarded reader independently rechecks live authorization before mapping proven corruption to a
generic permanent failure, so current revocation and replacement take priority. Runtime factories
and required slots use the new descriptor; revision-1 binding is rejected rather than adapted.

The GuardedStates capability is revision 3. Its own read joins the same pinned binding and fresh
rights checks before returning `StateCorrupt`; the foreign read exposes only generic failure.
Revision-2 providers are rejected by the declaration compiler. The checked Host profile retains
the owner corruption, current authorization, replacement race and both revision controls.
