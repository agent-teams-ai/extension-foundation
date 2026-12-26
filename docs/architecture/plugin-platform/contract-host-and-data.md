---
id: architecture.plugin-platform-contract-host-and-data
type: architecture
status: proposed
owner: architecture
summary: Author syntax, six typed actions with their execution order, the Host engine, the relation graph, plugin data and updates.
related:
  - ADR-0024
  - ADR-0011
  - ADR-0021
  - ADR-0022
---

# Plugin Contract, Host And Data

## Purpose

One contract lets an application, a plugin and a plugin of a plugin extend each
other in the same way. This plan fixes the author syntax, what the Host does with
it, and how plugin data survives updates.

## Author syntax

The example has three authors. `acme/projects` opens tabs and an operation.
`bob/history` adds a tab, opens its own place inside that tab and works in the
background. `carol/rules` extends both. It was compiled as separate files with
TypeScript 7.1.2 in strict mode; imports are omitted here. Execution is proved in steps
4-8.

### The first plugin: opens a place and an operation

```ts
// acme/projects: contract.ts, published as the contract package
export const projectTabs = definePoint("acme/projects/tabs", {
  kind: tab,
  input: Type.Object({ projectId: Type.String() }),
})
export const overviewTab = defineItem(projectTabs, "acme/projects/overview", {
  allow: ["change", "replace"],
})
export const createTask = defineOperation("acme/projects/create-task", {
  input: Type.Object({ projectId: Type.String(), title: Type.String() }),
  output: Type.Object({ id: Type.String(), title: Type.String() }),
  object: "projectId",
  allow: ["check", "wrap", "observe", "replace"],
  uses: [issues.create.on({ project: "projectId" })],
})

// needs.ts
export const needs = defineNeeds(projects.read)
export type TabCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>
export type TaskCtx = Ctx<{ operation: typeof createTask }>

// plugin.ts
export default definePlugin({
  id: "acme/projects",
  contributes: [
    projectTabs.add(overviewTab, { title: "Overview", uses: needs, view: () => import("./overview") }),
    createTask.handle("main", { run: () => import("./create-task") }),
  ],
})

// overview.tsx: a view is a React component made of standard components
export default function Overview({ ctx }: { ctx: TabCtx }) {
  const project = useCall(() => ctx.projects.read({ id: ctx.input.projectId }), [ctx.input.projectId])
  return <Text>{project.value?.name ?? "..."}</Text>
}

// create-task.ts: the operation itself
export async function run(input: In<typeof createTask>, ctx: TaskCtx): Promise<Out<typeof createTask>> {
  const issue = await ctx.issues.create({ project: input.projectId, title: input.title })
  return { id: issue.id, title: input.title }
}
```

### The second plugin: adds a tab, opens a place inside it, works in the background

```ts
// bob/history: contract.ts
export const historyTab = defineItem(projectTabs, "bob/history/tab", { allow: ["change"] })
export const entryPanels = definePoint("bob/history/entry-panels", {
  kind: menuAction,
  input: Type.Object({ entryId: Type.String() }),
})
export const refreshed = defineState("bob/history/refreshed", { value: Type.String(), initial: "" })

// needs.ts: another plugin's operation is a need like any other
export const needs = defineNeeds(projects.read, createTask)
export type HistoryCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>

// plugin.ts
export default definePlugin({
  id: "bob/history",
  contributes: [
    projectTabs.add(historyTab, { title: "History", uses: needs, view: () => import("./view") }),
    schedule.add("refresh", { every: "1h", run: () => import("./refresh") }),
  ],
})

// view.tsx: a view that shows other plugins inside itself
export default function History({ ctx }: { ctx: HistoryCtx }) {
  const create = () =>
    ctx.call(createTask, { projectId: ctx.input.projectId, title: "Review history" })
  return (
    <Stack gap="medium">
      <Action label="Create a task" onPress={create} />
      <Place point={entryPanels} input={{ entryId: "latest" }} />
    </Stack>
  )
}

// refresh.ts: background work
export async function run(ctx: Ctx<{}>) {
  await ctx.state(refreshed).set(new Date().toISOString())
}
```

### The third plugin: extends both with all six actions

```ts
// carol/rules: state.ts
export const lastTask = defineState("carol/rules/last-task", { value: Type.String(), initial: "" })

// plugin.ts
export default definePlugin({
  id: "carol/rules",
  contributes: [
    entryPanels.add("risk", { title: "Risk", view: () => import("./panel") }),
    historyTab.change("shorter", { title: "Log" }),
    createTask.check("title", { run: () => import("./title") }),
    createTask.wrap("prefix", { run: () => import("./prefix") }),
    createTask.observe("count", { run: () => import("./count") }),
    createTask.replace("local", { run: () => import("./local-task") }),
  ],
})

// title.ts: check, sees the title that prefix.ts has changed
export async function run(input: In<typeof createTask>): Promise<Verdict> {
  return input.title.length <= 40 ? true : { refuse: "The title is too long" }
}
// prefix.ts: wrap
export async function run(input: In<typeof createTask>, next: Next<typeof createTask>) {
  return next({ ...input, title: `[Team] ${input.title}` })
}
// count.ts: observe
export async function run(done: Done<typeof createTask>, ctx: Ctx<{}>) {
  await ctx.state(lastTask).set(done.output.id)
}
// local-task.ts: replace, used only when the user chooses it
export async function run(input: In<typeof createTask>) {
  return { id: "local-1", title: input.title }
}
```

### What the syntax fixes

| Object | Actions on it | File exports |
| --- | --- | --- |
| Place | `add` | A React component by default, or `mount(element, ctx)`; see [two forms of a view](interface-and-places.md#two-forms-of-a-view) |
| Item in a place | `change`, `replace` | fields, or a view |
| Operation | `handle` by its owner, or by others if the owner opened it; `check`, `wrap`, `observe`, `replace` by others | `run` |
| Event | `observe` | `run(event, ctx)` |
| `schedule` | `add` with `every` | `run(ctx)` |
| State | `read` by others, if the owner allows it | none |

- Every contribution has a name, also `handle`. Grants, the user's choice and history refer to it, so it is unique in the plugin, whatever the action, and differs from the names of the plugin's operations, places, events and states.
- Names that leave the plugin are full: `bob/history/tab`. Names inside `plugin.ts` are
  short, and the Host adds the plugin ID. `kit check` compares full names with the ID.
- Application capabilities are called by name, `ctx.projects.read`. An operation of
  another plugin is called as `ctx.call(createTask, input)`, so two plugins with similar
  names cannot collide.
- An item without `defineItem` is closed for others. The author of a tab opens it in the
  same way as the owner of the place.
- `view` is one loader or a list, best first. A loader with options is
  `{ load: () => import("./editor"), styles: "own" }`; options belong to a view, not to the
  contribution. See [views](logic-and-views.md#views).
- `replace` of an item takes `uses`, `input` and `view` exactly as `add` does; `replace` of an
  operation takes `uses` and `run`.
- `allow: ["handle"]` on an operation without own code means "somebody else must answer
  this"; see [connectors](logic-and-views.md#connectors).
- Every contribution states its own needs in `uses`; without it there are none. There is
  no list for the whole plugin. `kit create` writes the line. The code of an operation
  gets exactly the `uses` of that operation, so it has no second list.
- Built-in features use exactly these calls. There is no second route for the owner.
- `definePlugin`, `definePoint` and `Ctx` take named fields: a new field does not break
  old plugins.
- Needs live in their own file, because keeping them inside `plugin.ts` creates a
  circular type.
- `contributes` only describes. Importing `plugin.ts` performs no action.
- Everything with an own public name is exported from `contract.ts`, or from `state.ts` if others do not
  need it; both may pass on exports of other files. `kit` finds definitions there. A definition
  elsewhere is an error of `kit check`, not a silent omission.

These mistakes did not compile in the same check: an action that the owner did not allow,
an unknown field, a component for another place, a check that returns a result, a wrapper
with a wrong result, wrong input of a shown place or called operation, an undeclared
capability or operation, a view whose needs are missing in `uses`, an inner need with an
object but without `on`, a list used without checking that it is complete, and a view that
writes state.

Step 2 adds these to the list: a `handle` without a name, `uses` in the handler of an operation that
already declares its own, a call of the plugin's own operation without `uses`, `ctx.prepare` of an operation missing in `uses`, a view whose input
differs from the place without a matching `input`, an operation
without `object`, and a field in `object` or `returns` that the schema does not
have.

Two errors would otherwise say only "not assignable to never": needs missing in `uses`, and `uses` in a
`handle` that must not have them. They contain a sentence that says what to do.

Types do not know who owns an operation. So a foreign `handle` without `allow: ["handle"]` compiles;
`kit check` refuses it by comparing the names, and the Host refuses it again at installation.

### Rules that keep a plugin movable

1. The application is reachable only through `ctx`. Calls are asynchronous.
2. Input and output are JSON data and arrive as copies. Dates and large integers
   are strings. A file or stream is a reference with methods in `ctx`.
3. Errors differ by `code`, never by `instanceof`.
4. News from the application arrives as an [event](#events-and-long-work), not through a callback given
   to the application. A view watches state. Streams such as live audio are not supported yet; they
   will be a new kind of contract.
5. Several changes together are one command with a list, not a transaction
   function.
6. Everything a plugin remembers is declared with `defineState`. A plugin may be restarted
   at any time.
7. Network requests go through `ctx.http`, which also offers a `fetch` for libraries.
   The Host performs them.
8. The top level of a file does nothing.

## Six actions

| Action | Purpose | May stop the operation | May change data |
| --- | --- | --- | --- |
| `add` | Put a new contribution into a place | no | own only |
| `change` | Set named fields of someone's contribution | no | allowed fields |
| `check` | Allow or refuse an operation | yes, with a reason | no |
| `wrap` | Adjust input or output around an operation | no | input, output |
| `replace` | Provide another implementation, chosen by the user | no | whole result |
| `observe` | Learn that an operation succeeded | no | no |

They replace the current four words. `decorate` mixed changing data with wrapping
an operation, and nothing expressed a refusal.

Execution order of an operation:

1. Permission decision on the original input, before any plugin code: for the caller,
   for each participant, and for everything the operation declares inside. A refusal ends
   here. A participant without a grant does not run and sees nothing.
2. `wrap` from outside in, may change the input.
3. If the input changed, its schema and all decisions of step 1 are checked again. A
   wrapper cannot move the call to an object that the user did not allow.
4. `check`, in parallel, on the final input. One refusal or a broken check stops
   the operation. All reasons are shown together.
5. A missing permission for the final input ends the call here with `denied` and stores a question. Nothing waits for the answer; the person repeats the action.
6. The operation or its replacement, once.
7. `wrap` from inside out, may change the output within its schema.
8. `observe` after success. Its failure affects nobody.

Rules:

- `wrap` calls `next` exactly once. A wrapper that fails before `next` or does not call
  it is skipped and reported.
- For an operation whose [effective effect](needs-permissions-and-commands.md#effect-of-an-opened-operation)
  is `send` or `run`, such a failure always stops the operation, because the wrapper may
  be the one that removes private data. Nobody can weaken this. The owner may choose the
  same for other operations with `onWrapError: "stop"`.
- After `next` the operation is already done: a failing wrapper cannot undo it, so the
  received result is used and the failure is reported.
- The Host records a refusal outside the wrapper chain. A wrapper cannot see,
  hide or replace it.
- `replace` keeps the ID and contract of the original, so changes by other
  plugins continue to apply. Removing the replacement returns the original.
- Contributions placed by the user come first, in the user's order. The rest follow by their full ID.
  Installation order has no effect. There are no numeric priorities. Named groups declared by
  the owner can be added later without changing plugins.
- Two plugins that set one field to the same value agree. Different values are a
  conflict: the original stays and the user chooses.

## Events and long work

An application also changes without a call of an operation: a file is edited, another service sends
a message, a process ends. Its owner declares an event:

```ts
export const meetingEnded = defineEvent("acme/meeting-ended", {
  data: Type.Object({ meetingId: Type.String() }),
  object: meeting.from({ id: "meetingId" }),
})
// in a plugin
meetingEnded.observe("tasks", { uses: needs, run: () => import("./tasks") })
// in the application
await host.emit(meetingEnded, { meetingId }, { eventId, subject })
```

- The handler receives `{ id, data }`.
- An event only informs. Nobody can refuse or change it; for that the application calls an
  operation.
- The same event may come twice and in another order. `event.id` stays the same, and a plugin
  must tolerate a repeat. The same holds for `observe` of an operation.
- Until step 6 an event lives in memory and is lost if the application is killed. From step 6 it is
  stored and repeated until the plugin finishes, at most 8 times.
- Listening needs a grant and counts as reading `object`.
- A call or event started by a handler keeps the chain of its cause, also in a stored event. The
  chain is at most 16 deep, as for calls, and one first cause leads to at most 1,000 deliveries. Then
  the next call or event is refused with `cascade-limit`, the application sees which plugins took
  part, and other chains go on. An application that calls outside services and gets an event back
  passes `origin`; without it a new chain begins.
- A change that the application neither makes through the Host nor reports as an event is not seen
  by plugins or the history. The Host cannot find it.
- A plugin has no web address of its own. The application receives and checks a message from outside
  and emits an event.

`defineOperation(..., { long: true })` allows up to 5 minutes instead of 10 seconds. The work continues
when the view closes. `ctx.signal` reports cancellation, and progress is ordinary state.

### Delivery and shutdown

H4 belongs to `actions/application/records/events.ts` and the existing
delivery owner. Keep the reservation for an event until its authoritative
read and transition have finished. A repeated emit joins the existing
reservation. After a lost acknowledgement, recover the stored pending
listeners before deciding whether to enqueue. Repeating persistence must
never deliberately invoke an already completed listener.

Keep at most one unresolved write per record. Wait outside the short
uninterruptible transition, retain the original completion and apply its
result only to that record and expected revision. New changes queue behind
the pending write or coalesce into the next snapshot. A timeout stops the
wait. It does not prove rejection. Persist a recovery obligation or retain
the live owner until the outcome is known. Report incomplete shutdown
with the outstanding identity and no event payload. Do not drop the lock
and issue a conflicting write merely to make close return.

Distinguish temporary storage failure from a missing or permanently refused
target. Retry a failed restore through the existing schedule. Recover stored
roots before pruning their grants. Record the boundary of at-least-once
delivery across crashes. External effects need the existing activity ID and
the capability owner's repeat protection. Exercise a delayed read racing
a duplicate emit, a lost save reply and a never-settling write during close.

#### Delivery decisions under interruption

| Interruption | Resume at | Must not happen |
| --- | --- | --- |
| Restore is incomplete when a duplicate event arrives | Join the existing load for that area and event identity, then compare the retained event | Starting two listener queues from a stale empty read |
| A listener is done but its acknowledgement is uncertain | Retain the finished result and persist the remaining waiting set under the same owner | Calling the listener again just to repair a storage write |
| One listener is temporarily unavailable | Keep only its outstanding work according to the declared hold and expiry rules. Other listeners can progress | Reopening every completed listener or treating an access outage as permanent removal |
| A process dies after the external effect but before recording success | Resume with the original activity identity and the capability owner's repeat policy. Surface uncertainty when safe replay is unavailable | Claiming exactly-once delivery from an in-memory lock |
| Close begins with a write still outstanding | Reject new delivery, detach inputs, account for pending roots and report the outstanding identity | Reporting successful release or allowing an old completion to remove a newer record |

The event owner retains roots through actual completion. A root with a
sleeping delivery can outlive its outer call. Grant cleanup consults the
same lifetime. Recovery does not require an additional event bus.

## Host engine

Modules of the engine: installation records, planning, permissions, pending
questions, plugin data, running, relation graph, diagnostics. They are Get Modular
modules composed once at application start. Installed plugins are data, not rows
of that composition: one broken plugin must disable one contribution, not the
application.

**Each running plugin has its own scope.** One composition of a plugin instance is prepared once
with the Get Modular Effect adapter. Each start builds its layer in a new Effect scope; the manifest
and ports arrive as inputs. Calls, subscriptions, timers, mounted components and background work
belong to that scope. Disabling, updating or a crash closes it. Every test ends by closing all scopes
and fails on a resource, subscription or cleanup debt that remains. An installed
plugin that is not running has no scope.

The scope has one owner, the generation of Live Module Updates:

| Part of the owner | What the Host does |
| --- | --- |
| `open` | Creates an empty Effect scope at once, starts nothing |
| `prepare` | Builds the layer in this scope |
| `close` | Interrupts a build that still runs, waits for it, closes the scope and reports. The first report is kept and returned to every later caller |

At the first start the Host opens and prepares the owner itself and hands it to the runtime as the
initial generation. For an update, from step 7, the runtime calls the same three functions.

Closing a runtime waits for calls that still run. So stopping a plugin first refuses new calls, then
aborts `ctx.signal` and answers the callers with `cancelled`, and then closes. Code in the same process cannot
be killed: a call that ignores the signal for 5 seconds is left behind and reported as a debt.

- The scope is not a child of the Host scope. The module `running` has one finalizer, which stops new
  calls and closes all generations. So there is one way to close a plugin, not two.
- A failed cleanup is shown as a debt of that plugin. A repeated close does not repair it and does not
  claim to.
- `@get-modular/resources` and the lifecycle kernel are not used in the engine: they would be a second
  owner of the same resources.

| Operation | Result |
| --- | --- |
| `install`, `update`, `remove` | A preview first, then a command bound to the previewed revision |
| `enable`, `disable` | Contributions appear or disappear; data stays |
| `call` | Typed result or a coded error, with deadline and cancellation. An operation that changes, sends or runs starts only after its history line is stored (from step 6) |
| `explain`, `impact`, `path`, `conflicts`, `cycles`, `reach`, `diff` | Answers from the relation graph |
| `previewRun`, `setRun` | See [execution](execution-and-isolation.md) |

- A preview runs no plugin code. A stale preview is refused with
  `revision-changed`.
- Starting limits: message 1 MB, call from the interface 10 seconds, background
  call 5 minutes, call depth 16. Applications may lower a limit only before they
  accept plugins, because lowering it later breaks plugins.
- The application supplies ports: storage, secrets, identity of the current subject, "may
  this subject do it here", containers of an object, names and transport to the client. Every port has a
  ready in-memory version for tests.
- Every installation belongs to one **area**: an ID from the application, for example a workspace, a
  chat server or a person. Records, grants, state and history have the area in their key from the
  first release. One Host serves many areas.
- **One process is the Host.** Other processes of the application, such as a web server and a
  worker, call operations and emit events through the transport. If the Host cannot be reached, an
  operation that plugins may check or change is refused, not executed without them.
- The application reports `objectRemoved(object)` and `objectRenamed(from, to)`. The Host then removes
  or moves grants and state of that object. An application whose IDs are names chosen by people
  must report this; otherwise a new object with an old name would inherit old grants.
- A capability receives `origin.activity`, a stable ID for its own protection from sending
  twice. After "result unknown" a repeat is only started by a person, with a warning, and carries
  `origin.repeats`.
- Basic storage reads records and saves by expected revision. Live
  publication also requires the [adapter guarantees](#what-the-current-storage-adapter-has-to-change)
  below. Estimate effort for the actual adapter and its conformance cases.
- History is a **separate** port, because it grows by lines and is not one record:
  `append(line)`, a bounded activity query and `prune(rule)`. See
  [who changed what](needs-permissions-and-commands.md#who-changed-what-and-from-what).
- No plugin code runs inside an application database transaction.
- The stored records are the truth. What runs, the actions and the graph follow from them. So a command
  writes the record and then brings the rest into line, and the same step runs after a restart. There
  is no undo that could itself fail halfway.

### Host modules

Every module is a feature of `packages/host` in the layout of the Get Modular
[Consumer Module Standard](https://github.com/agent-teams-ai/get-modular/blob/main/docs/architecture/common-assembly.md#consumer-module-standard):

```text
packages/host/src/
  composition/host.root.ts              lists groups, nothing else
  features/installations/
    contracts/                          port types
    domain/  application/  adapters/
    composition/
      installations.contracts.ts        descriptors: extension-foundation/host/installations
      installations.declaration.ts
      installations.module.ts           at most 80 lines
      installations.group.ts
```

- `@get-modular/*` is imported only in `composition/` and in tests. `domain/` has no Effect types.
- Blocking checks: `checkNamespaces`, `checkModuleLayout`, `checkWiring` against a hand-written list,
  and the lint rules of the standard, for `packages/host` only.
- Prefer a call between modules. The module `commands` saves the record, then calls `running`, then
  the graph. The graph is computed for a revision of the records when somebody asks. Permissions are
  read at each call, and a revocation calls `running` to close subscriptions. So the engine needs no
  common event bus and no observed store between its modules.
- `host/client` keeps the state of the interface in `@get-modular/observation`, with one writer.
- Watching `defineState` is a contract of `core`, which knows neither library. In the Host it is served by
  an Effect `SubscriptionRef` for each watched key: only the latest value, closed with the scope.

### Where Effect is used

| Need | Means |
| --- | --- |
| Life of the Host and of a plugin | `Layer`, `Scope`, one `ManagedRuntime` behind the public API |
| Limit of time, cancellation | `Effect.timeout`, interruption connected to `ctx.signal` |
| Own error, defect, cancellation | `Data.TaggedError` and `Cause` inside, stable codes outside |
| Several `check` and `observe` at once | `Effect.forEach` with a limit; one failing `observe` does not stop the others |
| Events in memory until step 6 | A bounded `Queue`; when full, `emit` answers `limited` |
| Time | `Clock`, and `TestClock` in our tests. Applications get `advance` from `host/testing` |
| Repeats of stored events, checks for updates, removal of old data | `Schedule` over stored records, from step 6 |
| Relation graph | `effect/Graph` in one adapter |

Not used: `PubSub` as a common bus, `Stream` before plugins have streams, `effect/Schema` next to
TypeBox, `Effect.retry` around an operation, because the Host never repeats it. Ports that an application
implements return a `Promise`.

### One activation plan

H5 starts in `commands/application/use-cases/settle.ts`. Read the area
and choices once for a change. Derive one ordered active selection for a
successful pass. Stop unwanted plugins in reverse start order and walk
the missing entries in dependency order. A successful start changes only
the running map. Recompute when a failure or an actual input change alters
eligibility. Preserve the nearest cause and deterministic cycle diagnostic.

In `actions/application/use-cases/refresh-actions.ts` build operations,
events, conflict choices, idle entries and access facts from the same
candidate before exposing it. Bind them to the same plan revision through
declared slots. Keep actual rights and grants current at each decision.
The relation graph explains the selection. It does not choose a provider.
Notify after releasing the area permit.

When a generation changes, block affected admissions while the plan and
running generation disagree. Preserve unrelated work. On failure after
publication, keep the affected entry unavailable and rebuild from the
selected installation. Report the adoption failure separately. Never
apply old permissions to new code. Do not add a second generation pointer.

Count selection passes and storage reads in the scale fixture. Deduplicate
manifest reads within one area listing. Consider bounded storage batches
or a strongly connected component pass only where the measured bottleneck
justifies them. Preserve unknown and corrupt records as distinct outcomes.

#### Decision order during a partial start

1. Derive selection and ordering once from the listing and choices.
   Distinguish a missing manifest from a storage outage. A missing entry
   can be reported as broken. A failed read cannot justify uninstalling it.
2. With A required by B and unrelated C, stop B before A when both leave.
   Start A before B when both enter. If A fails, invalidate that selection
   and recompute with A failed for that digest. B waits with a reason.
   C remains usable. Repeating a settle with no changed facts must not
   restart C or duplicate its subscriptions.
3. Compute action readiness, permission flows and conflict information
   together from the eligible set. An affected source cannot call B with
   the previous plan's permissions while this work is in progress.
   Recheck mutable authorization at the operation. Notify observers only
   after the change permit is released.
4. A successful replacement already adopted by LMU must update the
   matching running entry before ordinary settle compares old and new
   digests. Do not stop B and start it a second time. A failed adoption
   leaves affected entry points unavailable pending reconciliation. Keep
   unrelated admissions open.

The useful measurements are selection calls per successful change, reads
per distinct digest, unexpected restarts and outstanding work. Indexing or
incremental graph algorithms belong only to a measured bottleneck.

### Who stores state

One installation record selects the active version, artifact digest, data
set and authoritative head together. Settings, grants, questions and stored
events remain separate. The Host implements LMU's `UpdateAuthority` on that
record. The reviewed fixed adapter refuses replacement until D4. Use the
installed authority contract cases against EF's adapter. The existing LMU
durable implementations have their own requirements and cannot silently
become a second canonical record for EF.

| Meaning | Contract |
| --- | --- |
| Plugin ID and contribution | Stable contract names across compatible releases. |
| Installation | Fresh identity on every create, even with the same ID and bytes after removal. |
| Selected head | Persist the generation ID and revision that publication actually selected. Restart can recover that head without manufacturing a different receipt. |
| Running instance | Recreate its scope, cancellation and page references on restart. Even the same head cannot revive a process-local handle. |
| Data set | Persistent identity of the selected state. Old and new code may share it only on the safe path below. |
| Revision and basis | Owner-issued conditional facts. A pending write for an older installation cannot succeed on a recreated key. |
| Attempt | One exact request, candidate, expected head and basis across retries and reconciliation. |
| View reference | Host-issued binding to a live connection, authorized installation, generation and contribution. Separate from the immutable file cache. |

### Conditional publication and recovery

S7 defines the persisted shapes. D4 adapts LMU. I7 coordinates data and
user consent. One application process owns the Host. Require exclusive
ownership and protection against late requests from a previous owner.
A second process must refuse to take authority while the first holds it.

1. Reserve at most one unresolved transition per installation. Retain the
   original request identity, old and staged data references and room for
   a terminal receipt. Reservation leaves the selected head unchanged.
   Issue the expected basis consistently with the reservation so writing
   bookkeeping does not invalidate its own request.
2. LMU owns preparation, admission and retirement. Its synchronous `read`
   returns a detached snapshot of the authoritative local projection.
   Fence affected admissions if a storage change may have reached the
   durable record while that projection is uncertain.
3. In one conditional mutation compare ownership, attempt, head and
   required basis, then save the selected package, data pointer and exact
   original receipt. Run no plugin code there. Repeating the identical
   request returns its result. An attempt ID with another payload is refused.
4. Start the caller deadline when starting the operation. A missing first
   response and an explicit unknown response both require recovery.
   The caller can receive a pending reference. Retain the original handle,
   release the area command permit and reconcile through LMU. Do not infer
   failure from a timeout, success from the current generation or either
   outcome from an absent receipt. A definitive rejection must preclude
   a later commit of that exact request.
5. Recover unresolved requests before conflicting commands after restart.
   Keep both possible sets and the original receipt while needed. Bounded
   history can evict only settled entries outside the supported replay
   window. If capacity is exhausted, refuse fresh changes with a reason.
   Never stop a healthy plugin just to bypass capacity.
6. A committed update, useful output on the new data, and retirement of
   old work are three observations. Record them separately. Switch schedules
   once. An old disposer closes only its own registration. Cleanup debt is
   visible even after the new version becomes useful.

An adapter must demonstrate how an outstanding request is resolved or
fenced. Conditional rejection against the same reservation is one option
if it wins atomically against a late commit. Otherwise retain uncertainty.
If the existing port cannot enforce the required condition, narrow the
supported profile or extend that port with the missing condition before
claiming live replacement. Do not substitute a sequence of independent
writes. See [the authority decision table](../../research/plugin-platform-readiness-review-2026-12-26.md#d4-and-i7-one-live-switch-and-one-recovery-rule).

### What the current storage adapter has to change

Use this sequence to size S7 and D2. The existing `PluginStorage` contract
compares a record key and a numeric revision or absence. The
[Notes adapter](../../../fixtures/notes/src/db/plugin-storage.ts) and
[memory adapter](../../../packages/host/src/features/installations/testing/memory-storage.ts)
both start a newly inserted key at revision 1. Suppose A prepares a save
against revision 1, A is removed, and an unrelated B is installed under
the same name at revision 1. A delayed save or delete from A can satisfy
that comparison. A fresh ID inside the incoming JSON cannot by itself
protect B.

1. In S7 distinguish a condition the adapter enforces at mutation from
   metadata the Host can only inspect earlier. For the fixture profile,
   use an installation identity in the conditional mutation or a revision
   that cannot repeat while earlier writes remain possible. Protect both
   save and remove. Old create-if-absent work must also finish or be
   excluded before that name becomes free again. A preceding read leaves
   an interval for a competing write.
2. Keep one selected record. The schema in `installations/domain/records.ts`
   is closed. Both `create-installation.ts` and `save-installation.ts`
   reconstruct it from named fields. Update all three together. Preserve
   the fields across enable, disable and an ordinary settings change.
   Reject a corrupt or inconsistent selection and protect its reachable
   data. Never fill in missing authority fields on an existing row.
3. In D2 apply the same rule to state, archive and cleanup. Use unique
   data set identities across installations, including the first one.
   Protect a whole-set deletion from racing an adoption. A key prefix
   identifies candidates to inspect, without proving who still owns them.
4. Exercise a stale save, stale remove and delayed first insert after
   removal and recreation. Demonstrate a legitimate new write as a
   positive control. Repeat across a durable restart, including an old
   writer whose reply is still missing. Record which operations are
   conditional in the actual adapter. A single-process permit cannot
   exclude a previous process.
5. If the profile cannot establish exclusion, refuse the affected live
   operation before staging. Document the limitation for that profile.
   Do not introduce a second database, general transaction API or another
   switch just to make the fixture pass.

### One update observed at three boundaries

| Point | What a caller can conclude | What must still happen |
| --- | --- | --- |
| Preparation stops before publication | The target was never selected by this attempt | Drain its writers, release its own resources and retain A |
| Publication returns unknown or no reply | The operation reference names an unresolved attempt | Reconcile that exact attempt. Block conflicting work and retain both possible sets |
| Exact committed receipt for B | Storage selected B at that transition | Check the current selection before admission. A later change may already have superseded B |
| B returns a useful result under the matching policy | B was usable for that request | Confirm A's actual work ended and record any cleanup debt |
| A's release completes | Its reported resources can be accounted for | Leave all resources owned by B untouched |

D4 uses the installed LMU handle. A replay rejoins the same handle.
`firstPublication` is the first observation and does not change later.
Use `inspect` and `reconcile` for later knowledge. A preparation still
running can have no publication request yet. Do not turn a missing request
into a final rejection. A definitive refusal of a particular publication
differs from a refused start and from a stored rejected receipt. Preserve
the original reason. After a process restart recover from the durable
record and writer exclusion. A JavaScript handle cannot survive restart.

In the reviewed `running/adapters/runtime.ts` a cancelled caller may leave
after five seconds while its underlying invocation is still in the
`abandoned` set. A return to the caller cannot release that invocation's
write hold. With a copying migration, time out as busy if this work does
not drain. With unchanged shared data, keep the predecessor's work bounded
by its actual lifetime and recheck authority at effects. Keep one-way
cancellation and admission for unrelated work independent.

### Relation graph

A `RelationGraph` port over `effect/Graph` answers who adds, changes, wraps,
replaces, checks, observes, calls and requires what. It is built from manifests of
the already selected versions and from user choices. It selects nothing and is not
a second dependency planner.

- The module is marked unstable upstream, so only the adapter imports it. The
  fallback is `@dagrejs/graphlib`.
- Changes are applied in one batch, because each change copies the graph.
- Required dependencies must have no cycle. Two plugins may extend each other;
  the call depth limit stops endless calls.
- A manifest does not say whether an observed target is an event or an operation.
  When no active plugin opens it, the graph names it `operation:<id>`, also when
  its owner removed an event; `event:<id>` then has no links.
- `host/client` receives nodes and links as data and does not load the module.
- Default view: direct neighbors and the path between two plugins. The whole
  graph is for diagnostics only.

A probe with 10,000 generated plugins, 40,000 nodes and 63,000 links took 243 ms
to build and at most 303 ms per query on one Apple Silicon machine. This is a
margin, not a capacity claim.

## Plugin data

- All data is named records declared with `defineState`: schema, first value, an optional
  key, and whose it is, see below. It is
  kept until removal, or only while the application runs with `keep: "session"`. There is
  no second, untyped storage.
- In a view `read()` answers at once with the last confirmed value. In code with `run` it returns a
  promise, and there are `set(value)` and `update((current) => next)`. `update` repeats if somebody wrote
  meanwhile, so two runs do not lose each other's change.
- Only code with `run` writes state. Views read and watch it and call operations. Several
  watchers see one confirmed value. Each value keeps its revision and the ID of the activity that
  wrote it.
- Reading, writing and watching exist from step 4, because logic and views need them.
  Migrations and retention after removal come in step 7. Export is deferred.
- `for` says whose a record is:

  | `for` | Who sees it |
  | --- | --- |
  | `"person"` (default) | The person for whom it was written |
  | `"object"` with `object: repository.from({ id: "repositoryId" })` | Everybody who may read that object; the Host asks at each reading. Removed together with the object |
  | `"everyone"` | Everybody in the area. Writing counts as sending to them in [read-send pairs](needs-permissions-and-commands.md#reading-and-sending) |

  Without this a summary made with the rights of an administrator would be visible to
  every member.
- Only the plugin that owns a state writes it. The generated contract package exports an open state in
  a form that has `read` and `watch` but no `set`, and `ctx.state` accepts it only if it is in
  `uses`. The Host refuses a foreign write as well.
- `allow: ["read"]` lets other plugins read and watch a record. For them it is a need with
  permission, like any other.
- Data belongs to the user or the installation area, not to the plugin author.
  A plugin reads only its own data and only through the Host.

### Choosing a data set

Use the same pure decision in `kit check --against`, preview and execution.
Include the complete persistent state inventory, ownership, object and key
bindings, schemas, step names and any retained branch. Preserve the named
`defineStep` mechanism. Released steps are immutable. A semantic change
can need an explicit step even when its schema has the same shape.

| Change | Decision |
| --- | --- |
| Identical inventory and meaning, no branch to merge, safe overlap | Share the set. Keep current authorization on every protected effect. |
| Added or removed state, renamed state, compatible expansion, new step or retained branch | Copy mapped records to a fresh set. A compatible optional field requires no author step. |
| Owner, key or object semantics changed | Require a distinct state or an explicitly authorized transfer. Never guess the owner. |
| Incompatible shape without steps, ambiguous mapping or changed step prefix | Refuse before publication and report the state and reason. |

Check the entire inventory even when no pairs match. If A stores
`filters`, B removes it and C reuses the name, C starts with its declared
initial value. An old record cannot reappear simply because its name matches.

Hold new calls and schedules before copying. Let admitted work drain,
including nested calls and pending writes. A caller's timeout cannot free
its write hold. On `busy` with no switch, queued calls resume against the
original version within their own deadlines. Bind a write to the authorized
installation and set through commit. A key re-read alone cannot detect a
reinstall. Apply ordered steps to copies, check the final schema and size
and keep the old set intact on failure.

### Returning to an earlier version

1. Keep the exact prior set. A record copied during replacement carries
   `madeFrom`. Any normal write clears it, even when the value is equal.
   An object rename preserves it. A deleted record stays deleted.
2. On a preserving rollback use the exact earlier record when lineage and
   identity prove it is untouched. For changed or new records run the
   newer artifact's `down` steps in reverse order. A needed one-way step
   blocks this choice. Offer the earlier snapshot only with explicit
   confirmation of which subsequent changes will become invisible.
3. Keep a valid value unchanged. On a copy only, remove fields excluded
   by closed old objects. Preserve open-object fields. For `anyOf` accept
   projection only when every successful branch yields the same canonical
   value. On disagreement, excess work or invalid output refuse before
   publication. Require an explicit reverse step or snapshot choice.
4. Keep the newer set as `later`. On a compatible subsequent upgrade,
   restore a newer record when the current record still points to it.
   A genuine edit since rollback wins. If newer-only data cannot be carried
   forward, show that fact before approval. Never merge independent edits
   by guessing or promise that all incompatible information survives.
5. Calculate cleanup from current, previous, later, archive, unresolved
   attempts and actual runtime holds. An interrupted cleanup must re-read
   those facts before removing anything. Apply object removals and renames
   across retained sets so a rollback cannot restore revoked access.

### Worked example for the migration owner

A stores three saved filters under one person's account. B adds a field
through a named step. The update creates a separate set. B edits the second
filter, deletes a third existing record and adds a fourth. A later rollback
offers preserving edits or explicitly restoring the earlier snapshot.

| Record when rolling B back to A with edits | Required result |
| --- | --- |
| First filter still points at A's retained record | Copy that exact A value, even if B's reverse step is unavailable |
| Second filter was written, including a write of equal bytes | Run the required reverse steps in reverse order, validate the old shape and check the size |
| Third filter was deleted in B | Keep it absent. Do not iterate A and resurrect omitted rows |
| Fourth filter exists only in B under a state A understands | Apply the reverse path as for a changed record. If unavailable, refuse this choice before staging any output |
| A whole state was absent in B | Restore from A's protected snapshot only on explicit rollback, respecting later object deletion |
| Only B knows a state | Keep it on the later branch and show whether a subsequent upgrade can take it |

After preserving edits, a record that still points to B can recover B's
richer representation on a compatible upgrade. An edit made in A since
rollback wins over B. An ordinary deletion in A stays deleted. A later
release that merely reuses the name of an earlier dropped state is a new
state unless an explicit, compatible lineage connects it. Never consult a
random retained set by matching just the state name.

Preflight the whole plan for missing reverse steps, ambiguous ownership
and one-way edits. Recheck after drain. An unexpected failed transformation
mid-copy discards only staging after its writers stop. Report the state,
step and failure category without the user's record. No failed attempt
silently selects the snapshot alternative.

### Removal and retention

Disable stops work and keeps state. Remove and keep retires the installation,
questions, grants and secrets. It retains ordinary user data without an
automatic deadline by default. The application may require a finite policy.
Show the actual expiry before confirmation, persist its absolute deadline
and display it with the archive. A later default cannot shorten that
promise silently. Zero days is deletion and requires that explicit choice.

Delete only the approved archive identity after rechecking ownership under
the area permit. Retry interrupted deletion safely. Reinstall races must
never delete newly adopted data. Reuse requires an informed choice about
the origin and archived data. A new lifetime gets no previous grants or
secrets. If capacity prevents safe retention, report it before removal.
Export and declarative field transformations remain deferred.

### Removal, interrupted cleanup and reuse

| Last durable fact | Resume under the installation owner |
| --- | --- |
| No keep or delete decision recorded | Leave the installation intact. Never infer consent from missing files |
| Removal accepted and the installation still exists | Refuse new work for that lifetime. Finish retiring questions, grants, secrets and admitted writes. Repeating an already completed step is harmless |
| Archive and old installation both exist | Check the matching removal intent. Resume retiring the old owner without opening its archive to a second writer |
| Archive exists and a new installation is adopting it | Require the exact authorized transfer. When adoption committed, preserve the new owner. Remove only the obsolete archive reference |
| Deletion interrupted | Resume only the recorded identity. Re-read current owners before destructive work. A newer installation or unresolved adoption stops that pass |

Keep the distinction between a removal and a reuse in the existing
installation or archive record. If neither record proves the outcome,
preserve the data and surface recovery. An archive with an old source ID
does not establish that the current publisher is authorized to receive it.
No extra data service, background export or automatic reuse is required.

## Updates

D5 announces available versions. It never downloads and installs an update
by itself. Show the affected contributions, waiting plugins, new needs,
read/send pairs and data choices once for the whole change. Authorization
to install a version grants no new capability. Automatic installation and
digest blocking need separate origin and blocking policies.

The Host keeps the reviewed preview for install, update and rollback.
Bind it to the authenticated caller, area, action, installation lifetime,
expected revision, source and target digests, selected data, offered choices
and permission impact. A page returns an opaque reference and an allowed
choice. Recompute before mutation and again after draining when eligibility
can change. A stale transition requires a fresh preview. A lost reply
uses the original attempt, never a second publication. Disable and revoke
remain available and cannot be undone by a late result.

The review carries an operation identity before submission. Bind the
first accepted choice to it. A preview reference expires with its page
session. Knowledge of an operation ID grants no rights. On reconnect,
authorize status against the area and original actor before returning a
safe outcome. If no accepted change can be established within the retained
history, disclose that limit and inspect the current installation. Never
automatically retry a mutation just because its reply disappeared.

LMU coordinates every live switch, including rollback. A disabled plugin
uses the same storage conditions without starting a runtime. Keep the
[recovery rule](#conditional-publication-and-recovery) in one place.

### Discovery without installation

D5 reads only eligible source metadata. Use the existing source adapter's
reference rules, enforce the response and time limits and isolate failures
between sources. A source without listing support reports no hint.
Distinguish that from an attempted request that failed. A valid result
from another source remains visible.

Compare exact semantic versions. Ignore deprecated, future-dated or
undated entries. Require 24 hours since publication. A stable installation
never advances to a prerelease. A prerelease may advance along its own
base version or to a higher eligible stable release. Re-evaluate age
and the installed version when using cached metadata. Limit cached
visibility to the same trusted source context. On selection I7 reads
the actual artifact again. A moving tag or old hint is insufficient for
admission.

## Relation to accepted safety decisions

[ADR-0011](../../decisions/0011-extension-admission-custody-and-retirement-closure.md)
is a floor for production Hosts. The platform follows it for one application with
one writer:

| Clause | In this platform |
| --- | --- |
| Decisions bound to digest and revision, stale decision refused | Applies from step 4 |
| Old work finishes or is stopped before removal completes | Applies from step 4 |
| Only a proved effect advances an update | Applies from step 7 |
| No plugin code inside a transaction | Applies from step 4 |
| Remote leases, several Hosts sharing authority | Not supported; refused, not simulated |
| Isolation of untrusted code | Not claimed; see [OD-004](../../open-decisions/OD-004-isolated-execution-of-plugins.md) |

Before the first real application, a separate decision checks this table against
its deployment.

## Failures

| Situation | What the user sees |
| --- | --- |
| Owner of a place is not installed | The contribution waits for that plugin, by name |
| Root of a chain disappeared | One cause, not one error per dependent |
| Contribution crashes | Its name and "disable" in its own area; neighbors work |
| Incompatible update | Which contributions would stop, before the update |
| Application stopped during an update | One coherent version and set after reconciliation. A pending change stays visibly pending until then. |

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| C1, step 2 | New `core` API and types, including state and [separate logic](logic-and-views.md); the four-word contribution API and hand-written revisions are removed. The chain example compiles and its wrong variants do not | Execution | 950-1,600 |
| C2, step 4 | The runner `core/run` and the engine skeleton: storage and update authority over one record, a scope per plugin, areas, in-process start, call, long call, disable, remove, restart; read, write and watch of `defineState`; composition root and its checks | Permissions, interface, migrations | 1,500-2,400 |
| C3, step 5 | Execution of six actions, events in memory, conflicts, user order | Drawing the graph, stored events | 800-1,400 |
| C4, step 5 | `RelationGraph` port and queries | Editor | 300-500 |
| C5, step 7 | D1, S7, D2–D6 and I7 implement named migrations, update, explicit rollback and removal | Export, automatic installation and remote catalog | See step breakdown |

Retire any remaining legacy exports only after migrating their qualification consumers and documenting the break. Preserve historical evidence against its recorded versions.

## Acceptance of step 2

The compiler decides these in the pull request itself, on the examples of these plans and on wrong
variants. No separate probe is needed. If an example cannot be typed as written, the pull request
changes the example and names the reason.

1. Every code example of the plans compiles, and every error listed under
   [what the syntax fixes](#what-the-syntax-fixes) does not.
2. `on` of a capability and of an operation: all parts of the object, the right keys, no `on` with
   `object: "none"`. `on` and `with` in both orders keep what the other one set.
3. A need of an open-ended capability without `only` is not accepted by `defineNeeds`, also after
   `with({ why })`.
4. `ctx.settings` exists only with the settings in `uses`; a secret is a reference and not a
   string.
5. Views: one, several, with `styles`, in `add` and `replace`, with `input`; both forms of a file.
6. Foreign state: reading without a need and any writing do not compile.
7. `renamedFrom` is an option of every definition with a public name, and a name outside the own
   namespace is refused.
8. Properties and values of all 13 components, `component` and `defineComponent`.
9. Points of kind `spot` with `at` compile and are in the manifest. The Host reports them as "not
   supported yet" until step 8c, special components until step 8b, and `frame` until the
   [deferred part](README.md#deferred-with-a-prepared-seam).
10. `requires` in the manifest follows from the needs without a line by the author.

## Checks

1. A plugin extends a plugin that extends a plugin; disabling the middle one names
   one cause and enabling it restores everything.
2. The same set of plugins installed in three orders gives the same result.
3. A refusal passes through a hostile wrapper unchanged and the operation does not
   run.
4. Two plugins change one field differently: the original stays, the user's choice
   survives an update of both.
5. Kill the application at each update step. Recover to one consistent version and set. A late response or unresolved receipt cannot trigger another switch.
6. A failed migration leaves the old version working with old data.
7. Changing an object received from the Host does not change application data.
8. After each scenario all plugin scopes are closed and nothing remains open.
