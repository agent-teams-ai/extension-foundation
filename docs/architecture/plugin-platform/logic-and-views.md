---
id: architecture.plugin-platform-logic-and-views
type: architecture
status: proposed
owner: architecture
summary: Plugin logic written once and separated from views, connectors to different applications, and use of the same logic without the plugin system.
related:
  - ADR-0029
  - ADR-0026
---

# Plugin Logic And Views

<!-- cspell:words tamagui -->

## Purpose

An author writes the behavior of a plugin once. Each application gets a view that fits it.
The same logic also works in a program that has no plugin system. A plugin for one
application stays as simple as before: this separation is a choice, not a duty.

## Two kinds of plugin

| | For one application | Universal |
| --- | --- | --- |
| Uses | The application's capabilities directly | Its own requests, answered separately in each application |
| View | Standard and special components, HTML where wanted | One view from standard components for web, desktop and phone |
| Structure | One or a few files | `logic`, `views`, `connect` |
| `kit create` | default | `--universal` |

Turning the first into the second moves code between files. It changes neither the
contract nor stored data.

## Structure of a universal plugin

```text
history/
  logic/    contract.ts  index.ts  refresh.ts  hide.ts
  views/    page.tsx
  connect/  workspace.ts notes.ts
  plugin.ts
```

| Part | Contains | May import |
| --- | --- | --- |
| `logic` | Operations, state, rules, requests to the outside | `core` only. No page, framework, application or Host |
| `views` | Drawing and what the user has not sent yet: entered text, open menu, focus | Types and operations of `logic`, `core/ui`, a component library |
| `connect` | Answers to the requests of `logic` through capabilities of one application | `logic` contract, contract of that application |
| `plugin.ts` | The list of contributions | All of the above |

`definePlugin({ logic: history, ... })` turns on the check of these borders. `kit check`
compiles `logic` without page and Node types and refuses other imports.

### Logic

```ts
// logic/contract.ts
// a request: the plugin needs it, somebody else answers
export const loadEntries = defineOperation("bob/history/load-entries", {
  input: Subject, output: Type.Array(Entry), object: "subject", allow: ["handle"],
})
// state: only logic writes it, views read and watch
export const entries = defineState("bob/history/entries", {
  key: Subject, value: Type.Array(Entry), initial: [],
})
export const refresh = defineOperation("bob/history/refresh", {
  input: Subject, output: Type.Null(), object: "subject", uses: [loadEntries.on({ subject: "subject" })],
})
export const history = defineLogic({ entries, refresh, hide })

// logic/refresh.ts
export async function run(input: In<typeof refresh>, ctx: Ctx<{ operation: typeof refresh }>) {
  await ctx.state(entries, input).set(await ctx.call(loadEntries, input))
  return null
}
```

- A view calls an operation; the confirmed change comes back as state. A view never
  writes state.
- Every operation is useful without a view: a terminal, a test, an agent or background
  work calls the same one.
- Logic does not describe screens. "Selected tab" or "menu open" belongs to a view. If two
  views need the same step-by-step behavior, that behavior becomes state and operations.

### Connectors

```ts
// connect/needs.ts
export const workspaceNeeds = defineNeeds(projects.history.on({ id: "subject" }))

// connect/workspace.ts: how Workspace answers the request
export async function run(input: In<typeof loadEntries>, ctx: Ctx<{ needs: typeof workspaceNeeds }>) {
  const log = await ctx.projects.history({ id: input.subject })
  return log.map(e => ({ id: e.id, text: e.title }))
}

// plugin.ts
const pageNeeds = defineNeeds(refresh, hide) // own operations are listed too

export default definePlugin({
  id: "bob/history",
  logic: history,
  contributes: [
    ...handlers,
    loadEntries.handle("workspace", { uses: workspaceNeeds, run: () => import("./connect/workspace") }),
    loadEntries.handle("notes", { uses: notesNeeds, run: () => import("./connect/notes") }),
    projectTabs.add("tab", {
      title: "History", uses: pageNeeds, input: { subject: "projectId" }, view: () => import("./views/page"),
    }),
    notesPage.add("page", {
      title: "History", uses: pageNeeds, input: { subject: "noteId" }, view: () => import("./views/page"),
    }),
  ],
})
```

- One view serves places with different inputs. It states its own input,
  `Ctx<{ needs: typeof pageNeeds; input: typeof Subject }>`, and `input` of the contribution says
  from which field of the place each value comes. This is data in the manifest, in the same form as
  `on`. Without `input` the view receives the input of the place unchanged.
- There is no new mechanism. A connector is a `handle` of an operation that its owner
  opened for others, plus ordinary contributions to places.
- What belongs to another application is off, because its capability or place does not
  exist here. The page shows this as "for another application", not as an error.
- A connector can live in three places: in the plugin, in the application, or in a
  **separate plugin of a third author**. So a plugin can be adapted to a new application
  without its author.
- In one package the first handler that works here is used. If handlers of different
  plugins compete, the user chooses, as in any conflict.
- Without a handler the operation gives `unavailable`, and the plugin's page says that this
  application has no source of data for it.
- A connector from another plugin or author needs a grant before it runs, because it sees the
  request and gives the answer. See [taking part](needs-permissions-and-commands.md#permission-decision).
- Permissions belong to the connector, which knows the real capability and links its
  object to the request with `on`. The request itself
  gives no rights, and read-send pairs pass through it.

**Growth.** Ten plugins and ten applications could need a hundred connectors. When a second
plugin asks for the same thing with the same meaning, for example a list of tasks, that
request becomes a small shared contract with an owner. An application then answers it once
for all plugins. Such contracts are not invented in advance: similar fields with different
meaning are worse than two connectors.

## One contract for the application, a module and a plugin

Anyone who owns a behavior declares it in the same way, and others attach to it in the same
way:

| Who | Declares | Others can |
| --- | --- | --- |
| Application | Capabilities, places, operations | Need them, add to them, extend what is allowed |
| Module of an application | The same, under the name of the application | The same; the module may be rewritten without a change for plugins |
| Plugin | Places, operations, state, requests | The same, including plugins of plugins |

- A need refers to an imported contract, not to the program behind it.
- Only what the owner opened with `allow` can be extended. Everything else is closed.
- An application module composed with Get Modular connects its public contract at the
  application's composition. The slots between modules inside the application stay
  private: they are not automatically open to plugins.

### Adoption by a second application

Use the [feature design rule](README.md#feature-design-rule) when adding
a workflow to the application itself. Start from a typed operation, one
owner of its state and the smallest eligible extension points. Keep the
default contribution in the same action plan as installed alternatives.
A static Get Modular feature needs no installer solely to offer a place.
The application may distribute a managed built-in artifact when it actually
needs independent installation or versioning.

Exercise one packaged contribution in a headless Host and another application
with a different page and storage adapter. Only the concrete adapters and
the presentation should change. Carry the same typed meanings, operation
inputs, permission needs and version rules. Reuse no grants, subjects or
installation records across apps. If a needed capability is absent, identify
the affected contribution and leave independent behavior usable.

An authoring agent must be able to explain which named input is missing.
When the desired point is absent, propose an owner contract change. Never
select a private element, monkey-patch a method or obtain a service by name.

### Where to put a requested extension

| Author's request | Smallest suitable change | Stop at this boundary |
| --- | --- | --- |
| Add a second view of the same data | Contribute a view to the existing typed place and declare its reads | No new store or duplicate owner command |
| Display a value computed by another module | Read an immutable snapshot. Watch only if a later change matters to this view | No write into the provider's state and no parallel polling path |
| Add a rule before a protected operation | Use the existing decision point with its documented failure policy | A rule cannot remove product validation, authorization or the final owner write |
| Support another product's issue tracker | Implement the narrow connector in the product or a declared bridge | No new branch in portable logic for that product |
| React to every distinct completed operation | Use the owner's declared event if several independent reactors need it. Otherwise use a direct call | Never disguise a command as a notification |
| Change behavior with no eligible point | Ask the feature owner for a precise contract, conflict rule and default, or keep the invariant closed | No private import, global lookup or patching the renderer |

Example. The portable History operation asks for entries with a stable
subject ID and renders the result. In the page application a connector
maps that ID to the product's project and checks current membership.
In a headless fixture a different connector returns the same public
shape. A missing optional contribution should be explained locally.
A declared required connector that fails construction is a failure,
even if the page could render an empty table. A real successful empty
response displays the empty state. Keep these outcomes distinguishable.

The adoption record should identify the reusable plugin and contract
versions, the entry points the application supplied, and changes outside
the connector. If the second adopter had to copy authorization, update or
renderer coordination from another app, move the proven shared behavior
to its existing owner before presenting this as reuse. Leave presentation,
identity systems and concrete storage in the application.

## Views

The author may give several views for one contribution, best first. The Host takes the first
that works in this application.

| View | Looks like | Works | For |
| --- | --- | --- | --- |
| Only [standard components](interface-and-places.md#standard-components), also for the layout | The application: it implements each of them | Web, desktop, phone, all applications | The normal choice |
| Standard components inside own HTML | The application; plain HTML takes its shared styles | Web and desktop, all applications | Special layout, drawing |
| The same with a special component | The application | Only where that component exists | A feature of one application, for example a board |
| Own library | The author's library, with its own styles | Web and desktop | Editors, boards, an existing component |

A view is a React component by default, or `mount(element, ctx)`; from one source `kit` builds the
files for the web and for the phone. Details are in
[interface](interface-and-places.md#two-forms-of-a-view). One view is enough for all
applications. A separate view for one application, or a richer one for the web, is possible and
not required. If a view fails or needs a component that is absent, the next one is
used. Without a next view the place shows the error, and operations still work.

## Without the plugin system

```ts
import { runLogic } from "@extension-foundation/core/run"
import { handlers, history, loadEntries } from "@bob/history/logic"

const app = runLogic(history, {
  handlers: [...handlers, loadEntries.handle("database", { run: () => import("./load-from-database") })],
})
await app.refresh({ subject: "p1" })
const cell = app.entries({ subject: "p1" })     // read() and watch()
app.close()
```

In React the state connects with `useSyncExternalStore(cell.watch, cell.read)`, which is what
`useValue` does; for Vue it
takes one small function. Without
the Host a page may supply its own implementation of the standard components, or get the simple
look.

- `runLogic` is the same small runner that the Host uses in process. There is no second
  implementation. It has no Get Modular and no Effect and opens nothing at import.
- The author publishes the same source as an ordinary npm package with the entries `logic`
  and `views/*`. `kit create --universal` prepares them.
- By default state lives in memory. The application may give its own storage.

What a program without the Host does **not** get: permission questions, extension by other
plugins, installation and updates by the user, history. It gives the logic exactly the
functions that it passes in, but the code still runs with all rights of the program. Such a
package is a dependency chosen by a developer and is checked like any other dependency.

A bridge to the Model Context Protocol, a command line or another plugin system can be built
over the same object. None is built before somebody needs it.

## How this joins earlier decisions

These parts were described before in different repositories. This plan is the one place that
puts them together; the owners do not change.

| Earlier | There | Here |
| --- | --- | --- |
| Live Module Updates, headless plugins (proposed) | Capability core without a framework | `logic` |
| | Optional controller, only when two views share step-by-step behavior | State and operations, no separate kind of object |
| | Framework adapter | A view |
| | Product adapter to narrow ports | A connector |
| | Host-rendered, trusted native and isolated custom interface | Described view, the same view running in the application, frame |
| UI Foundation, ADR-0002 (accepted) | An ordinary plugin gives fields and actions as data, the application draws them | Described view |
| | `ui-tamagui` is not a plugin contract | Plugins know only the standard names; the application chooses the implementation |
| | An isolated screen receives the theme as data | Tokens in `ctx.ui.theme` |

What stays elsewhere: replacing a running version belongs to Live Module Updates, themes and
shared components to UI Foundation.

## Evidence

A probe wrote this logic once and used it in four programs: one with a separately built view
in React with components of the application, an ordinary React page without a Host, a Vue
page, and a terminal that drew a description. The three web programs worked in Chromium, Firefox and
WebKit. Logic that touched the page did not compile. Runner and logic took 1.3 KB
compressed, without the schema library. Permissions, extension by other plugins, React
Native and stored state were not part of it.

Lessons from other systems:

| System | Taken | Avoided |
| --- | --- | --- |
| [Backstage](https://github.com/backstage/backstage/blob/master/docs/architecture-decisions/adr011-plugin-package-structure.md) | Separate common and React parts | Five packages for a small plugin: here these are folders and entries of one package |
| [TanStack Table](https://tanstack.com/table/latest/docs/overview) | Core without a framework, thin adapters | An adapter for every framework: only used ones exist |
| [MCP Apps](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) | A useful result also when no view can be shown | - |
| [Adaptive Cards](https://learn.microsoft.com/en-us/adaptive-cards/authoring-cards/universal-action-model) | Replacement for an unknown element | Actions that differ between applications: an action here is always a typed operation |

## Failures

| Situation | Result |
| --- | --- |
| `logic` imports a page, framework or application | `kit check` fails and names the import |
| No connector for this application | `unavailable`, with the name of the request |
| A connector returns a wrong shape | The call fails with the connector's name; old state remains |
| No view fits | The contribution is skipped with a reason; operations still work |

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| L1, step 2 | `defineState`, `defineLogic`, `handle` opened for others, types | Execution | in C1 |
| L2, step 4 | `core/run`: the runner, used by the Host in process and alone | Permissions, storage adapters | in C2 |
| L3, step 3 | `kit create --universal`, border check of `logic` | Publishing for the author | in K1 |

## Checks

1. One universal plugin works in all four fixture applications and in an ordinary program
   without the Host. Its `logic` folder has the same digest everywhere.
2. A third author's connector adds a new application without a change in the plugin.
3. The ordinary program installs no Host, Get Modular, Effect or React through `logic`.
4. A view in React and one in Vue show the same change at the same time.
5. With the first view broken on purpose, the plugin continues in the next one.
