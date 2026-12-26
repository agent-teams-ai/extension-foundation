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
- Storage is a record with a revision: read, and save if the revision is
  unchanged. Applications implement it with their own ORM in about 60-100 lines
  and run the supplied conformance checks.
- History is a **separate** port, because it grows by lines and is not one record:
  `append(line)`, `query(filter, page)` and `prune(rule)`, about 50-80 lines more. See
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

### Who stores state

The Host is the only writer of one record per installation: active version and digest, data version, and the head and receipts of the last switch. Settings, grants, questions and stored events are records of their own.

- Each running plugin is one Live Module Updates runtime. The Host implements its
  `UpdateAuthority` port (`read`, `publish`, `lookup`) over the same record, so a
  switch and its data version cannot disagree. Until step 7 there is one generation, named by the
  digest, and `publish` refuses. From step 7 the supplied
  `live-module-updates/testing` contract cases check this implementation. `read` must
  answer at once, so the Host keeps the last committed record in memory.
- The ready `/postgres` and `/browser` stores of that library are not used. The first
  requires exactly PostgreSQL 19 on Linux, and they would be a second record about the
  same plugin. SQLite needs no addition there.
- After a restart the runtime is created from the record. The skeleton of step 4 already
  starts, disables and removes through it, so there is no temporary switch to replace
  later.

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
  Migrations, export and keeping data after removal come in step 7.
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
- A migration is a list of named steps. The Host finishes old calls, copies the
  data, runs missing steps, then switches. On failure the old version and old data
  remain.
- Disabling keeps data. After removal data is kept for 30 days by default and can
  be exported or deleted at once.
- A secret setting never reaches plugin code; see
  [needs](needs-permissions-and-commands.md#secrets).

## Updates

- Live Module Updates owns the switch of a running generation, for updates, for
  another way of running and for rollback. The Host has no second switch
  operation, and does not use the Get Modular lifecycle kernel directly.
- Automatic updates are on by default and can be turned off per plugin. A new
  version waits one day after publication by the source's own clock.
- The Host asks instead of updating when permissions grow, when the author or
  signing key changes, or when the update would disable another plugin's
  contribution.
- If one shared plugin changes, the user sees one question with the list of
  dependents, not one question per dependent.
- A version blocked as dangerous stops at once, also when automatic updates are
  off. Blocking is by content digest.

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
| Application stopped during an update | Either the old or the new version, never a mixture |

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| C1, step 2 | New `core` API and types, including state and [separate logic](logic-and-views.md); the four-word contribution API and hand-written revisions are removed. The chain example compiles and its wrong variants do not | Execution | 950-1,600 |
| C2, step 4 | The runner `core/run` and the engine skeleton: storage and update authority over one record, a scope per plugin, areas, in-process start, call, long call, disable, remove, restart; read, write and watch of `defineState`; composition root and its checks | Permissions, interface, migrations | 1,500-2,400 |
| C3, step 5 | Execution of six actions, events in memory, conflicts, user order | Drawing the graph, stored events | 800-1,400 |
| C4, step 5 | `RelationGraph` port and queries | Editor | 300-500 |
| C5, step 7 | Migrations, export and removal of data, updates through Live Module Updates, rollback | Remote catalog | 850-1,450 |

Removed in step 2: the old point and revision fields in `core`, their planner inputs,
and qualification fixtures that only serve them. A fixture that must stay for its
evidence uses the published archives it was recorded with. The project templates stay on
their published set until step 10. History documents stay.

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
5. The application is killed at each update step and restarts with one consistent
   version and its data.
6. A failed migration leaves the old version working with old data.
7. Changing an object received from the Host does not change application data.
8. After each scenario all plugin scopes are closed and nothing remains open.
