---
id: architecture.plugin-platform-interface-and-places
type: architecture
status: proposed
owner: architecture
summary: Headless plugin state, standard components that each application implements, the author's own layout and the first seven places.
related:
  - ADR-0026
  - ADR-0029
  - OD-005
---

# Plugin Interface And Places

<!-- cspell:words Tamagui Vuetify -->

## Purpose

An application with any UI library accepts plugins and keeps its own look. A plugin
normally looks like a part of that application. How logic is kept apart from views is in
[logic and views](logic-and-views.md).

## Three separate questions

Most confusion about plugin interfaces comes from mixing these questions. Here each has its
own answer, and one does not limit the others.

| Question | Answers | Who decides |
| --- | --- | --- |
| Who draws? | The plugin draws its layout; the application draws the standard components in it | The author, and may offer several views |
| Where? | In a list of the application; next to one element or around it; in an area such as a panel or page; above everything as a menu or window | The application opens the position, the author picks one, the user may move or hide it |
| How do styles meet? | Shared with the application; own; a frame | The author, within what the application allows |

## Levels

| Level | Platform gives | Application gives | Works on |
| --- | --- | --- | --- |
| State and commands | Questions, permissions, plugins, places, relations | Windows, lists, texts | Everywhere |
| View made only of standard components, also its layout | Names, properties, thin adapters, a simple default look | Its own implementation | Web, desktop, phone |
| Standard components inside the author's HTML | The same | The same | Web, desktop |
| Own component | An element, theme and window service | A place on the screen | Web, desktop |

The second level is the default of `kit create`. One portable view targets web and desktop now. Phone delivery awaits U9. HTML
inside it gives more freedom and gives up the phone. A large component library is for editors,
boards and existing components. A contribution may give
several views; the Host takes the first that works.

## Entries of the Host package

| Entry | Contents | Depends on |
| --- | --- | --- |
| `host/client` | Read-only state and typed commands | Get Modular |
| `host/dom` | Mounts a plugin's view, default look of components, theme, windows | `host/client`, DOM |
| `host/react` | Thin hooks, `<Place>`, `<Spot>` and the bridge that draws the application's components | `host/client`, React as a peer |
| `host/describe`, deferred | Runs a view without a screen and returns its description as data | `host/client`, React reconciler |
| `host/testing` | Host and storage conformance helpers | test only |
| `host/dom/testing` | Planned `checkBlocks` browser scenarios for the application component table | DOM, test only |

Plugin authors use two entries of the contract package: `core/ui` with names, properties and
schemas, and `core/ui/react` with components for a view written in React and the small hooks
`useValue` for state and `useCall` for reading.

Vue adapters, about 100 lines for an application and 50 for a plugin, live in a fixture. They
become packages when a second user needs them. A framework that can give a DOM element needs only
`host/dom`.

### What each step delivers

Follow [ADR-0024](../../decisions/0024-shared-plugin-host-and-six-actions.md)
for browser composition. Keep plain Get Modular inside the browser client
where composition is needed. No Effect, Node or React dependency belongs
in the framework-neutral client. An application using the client supplies
a transport and components. It need not import the Host's internal assembly
or use Get Modular for the rest of its own page.

| Stage | Owns and proves | Outside this stage |
| --- | --- | --- |
| S8 | State and command shapes, current item source, action inputs and invalidation meanings | No sockets, UI implementation or new policy engine |
| V1 | Authenticated connection, limits, request lifecycle, explicit list of allowed messages | No application login or business authorization rules |
| V2 | Recheck the current source, effective input, rights and state. Resolve personal arrangement and affected changes | No transport or renderer |
| V3 | One read-only projection per client, reconnection, immutable snapshots, typed commands, form and answer choices | No DOM, framework-specific data model or second copy of policy |
| V4 and I8a | Built-in rendering and the Notes window, trusted management and recovery controls | No automatic import of installed views |
| S9 and W1–W3 | Authorized file transfer, one mount and cleanup model, DOM components, page drafts and a thin React bridge | No new VM, component library or independent client per framework |
| I8b | One installed view in React, Vue and a plain page, including failure and replacement | Product-specific appearance stays in fixtures |
| Y1, Y2 and I8c | Spots, nested places, windows, restoration and focus | Phone, frames, generic window management outside plugin views |

Keep one source of truth for each fact. V1 owns transport sessions, V2
owns authorization at the effect, V3 owns what the page currently knows,
and a mounted component owns its temporary resources. A plain value
formatter, ID decoder or style helper does not require a separate module.

## State and commands

S8 defines one client protocol for all presentation adapters. The application
supplies the transport and authenticates the person at connection time.
The Host filters each reply for that area and person before sending it.

| Surface | Read | Request |
| --- | --- | --- |
| Questions | Eligible answers and the revision shown | `answer` with an offered choice and scope |
| Permissions | Visible needs, grants and trust | `allow`, `revoke`, `trust` subject to rights |
| Plugins | Installation, current generation status, pending operation and cleanup | Preview, install, enable, disable, update, roll back or remove with the required consent |
| Places | Items in resolved order | Personal `arrange`, or authorized area choice and order |
| Settings | Personal and shared values with secret placeholders | One owner per save with the approved destinations |
| History | Bounded activity pages for managers | Query the permitted page. Viewer-specific paths are deferred. |

Clients never receive the complete internal graph or a service locator.
Keep raw application operations and object lifecycle commands out of the
page command table. Delegate a view call through `callFrom` and the same
access decision as a non-UI call. An agent cannot answer a person's question.

### Connection and cancellation

1. After the format handshake, use increasing positive safe IDs for new asks
   and watches only. `stop` points to an existing ID. An already settled
   ID is a harmless late stop. A future ID is malformed. Stop a watch without
   another value and complete a cancelled ask once. A late reply loses the race.
2. Scope IDs and preview references to the connection. Keep a bounded table
   for install, update and rollback. Use [the common consent rule](contract-host-and-data.md#updates).
   Disconnect invalidates local references. An accepted operation still
   belongs to its Host attempt. Reconnect queries its status without replay.
3. Coalesce only state changes. Read once per authorized topic at a time.
   A signal during that read schedules one more read. Ignore replies from
   old connections. Reconnect with fresh authentication before showing
   protected data. Clear it immediately on revocation, explicit refusal,
   subject change or loss of the underlying view.
4. The ordinary message envelope is at most 1 MB including encoding.
   S9's larger view files use bounded ordered chunks with declared total
   bytes, file identity and final integrity check, or a separately authorized
   file URL. Never pass a 5 MB string as an ordinary 1 MB reply. A partial,
   oversized, mismatched or cancelled load never reaches the module cache.

#### Follow one request through a reconnect

A page watches a place with ID 4, then sends asks 5 and 6. It can stop
watch 4 after sending ask 6. A second stop of 4 is harmless. An unknown
future ID 7 is malformed. If ask 5 completes while its stop is in flight,
one outcome wins. The listener cannot receive a second answer.

For an update the user first sees the exact review and receives an
operation identity before submitting. If the connection disappears after
submission, invalidate the page's preview and do not resubmit. The Host
still owns accepted work. After fresh authentication read the status of
the same operation. An expired or missing status is an unresolved report
to the user, never permission to infer failure or retry an effect.
An old reply for ask 6 has no authority on a new connection with ID 6.

Use an explicit command allowlist. Do not mechanically expose every
future method added to the area API. Distinguish an invalid message,
a valid request denied by current rights and an unavailable source.
On application-side membership change the application must tell the
Host to invalidate affected observations or close the affected session.
Checking only when a value changes can leave sensitive data visible
indefinitely. An application that cannot notify or revoke sessions
cannot claim immediate removal of a remote display.

### View lifetime

Use a Host-issued reference that binds area, connection, authenticated
subject, installation lifetime, running generation and contribution.
Validate it for calls, state watches and file requests, including after
asynchronous work. Check current rights and declared uses. A client cannot
name an arbitrary contribution as authority. This handles stale views.
Code in a shared page remains cooperative under OD-004.

Use digest and path for immutable bytes. Use a distinct mount identity for
each instance. A built-in must also match its registered build and contribution.
A new installation with the same name, version or bytes cannot inherit the
previous reference. A timed-out mount that resolves late cleans up only its
own subscriptions, overlays and styles. Changing one item never remounts an
unrelated sibling. A failed component leaves the application fallback and
the trusted management route usable.

V3 owns the client-side state projection. V4 and W1–W3 render it. Pass new
input explicitly to `Mounted.update` and compare by canonical value. Keep
text, selection and focus on the page. A local edit revision distinguishes
an acknowledgement from an explicit reset. An old acknowledgement cannot
erase later typing. Preserve a compatible draft across an authorized update
of the same field and object. Clear on access loss. Never move a draft to
another person, installation or incompatible field. Do not persist secrets.

#### Worked examples for page state

- A local edit produces “A”, then “AB”, then “A” again. The first and
  third values are identical. A delayed correction for edit two cannot
  overwrite edit three. A newer explicit clear is honored even when its
  text equals an earlier value. Keep the edit identity in the page bridge
  and let the author express a reset deliberately. Do not require a new
  server store for keystrokes.
- Losing a transport hides protected values and blocks commands. Keep an
  ordinary unsent draft in memory only while the same page can reconnect.
  Show it again only when subject, installation, object, field compatibility
  and current access are confirmed. On failed reauthorization or revocation
  discard it. A secret is never kept through disconnect.
- If mount A times out, revoke its source and remove its owned element.
  Give fallback B its own element. A late disposer from A may release
  A's outstanding resources exactly once. It cannot clear B's element,
  decrement B's style count or return focus to a closed window.
- For a changed input while loading, keep the latest immutable value.
  Apply it once when mounting succeeds. Equal canonical input does not
  trigger another effect. No update is delivered after close.

#### Scope of edit tracking

The current `core/ui` contract in `ui/properties.ts` supplies a value and
a one-argument change callback. That alone carries no evidence that an
asynchronous value acknowledges the latest edit. S9 and W2 own this gap.
Keep ordinary synchronous fields simple. For asynchronous text, pass the
local edit identity through the typed change path and let the responding
side return it with an acknowledgement or explicit reset. Keep metadata
optional for a simple synchronous value. Do not infer a reset from an
unrelated render or an equality comparison.

Define the field data schema, callback type and corresponding examples
together. Update the generated bridge only where it fails to forward the
contract. W1 and W3 consume the same normalized behavior in W2. A field
without a stable identity must not inherit a draft from a previous mount.

### Nested places and windows

Deliver Y1 and Y2 in step 8c. Keep `before` and `after` as explicit
positions, `around` as a reversible move of the original element, and
`instead` as an owner-permitted choice with the same conflict rule as
replacement. Restore focus and the original element on failure. A window
and a nested place close with the view that opened them. A placement cycle
stops only its branch. Keep authorization prompts above contributed windows.
An empty point remains discoverable through the contract even with no views.

## Standard components

The platform defines a small set of components without a look: their names and properties. A
plugin uses them inside any layout of its own. Each application implements them once with its
own components.

```tsx
// a plugin: one view for web, desktop and phone
import { Action, Field, Row, Stack, Text } from "@extension-foundation/core/ui/react"

<Stack gap="medium" padding="medium" background="panel" radius={16}>
  <Text size="large" weight="strong">History</Text>
  <Field label="Comment" value={text} onChange={setText} />
  <Row gap="small" wrap>
    <Action label="Save" tone="primary" onPress={save} />
    <Action label="Share" look={{ background: "#7a3cff", color: "#ffffff" }} onPress={share} />
  </Row>
</Stack>
```

```tsx
// an application: its implementation, once for all plugins
<PluginHost components={{ stack: MyStack, row: MyRow, action: MyButton, field: MyInput }}>
```

The dependencies go to the contract and never between the two sides:

```text
plugin  ->  core/ui (names and properties)  <-  application
```

- The plugin does not import the application, and the application does not know the plugin.
  At run time the Host puts the application's button into the place of `Action`.
- The application owns the look, behavior and maintenance of its implementation. After a
  redesign all plugins follow it without a release.
- A component that the application did not implement has the simple default look of the
  platform. Therefore the application may start with none.
- On the web the two sides may use different frameworks, or different versions of one. There is
  no shared copy of React, so a new React in the application does not break plugins.

### Two forms of a view

| The file exports | For | Runs |
| --- | --- | --- |
| `default`: a React component with `{ ctx }` | The normal form | Web, desktop, phone, description |
| `mount(element, ctx)` | Another framework, an own library, plain page code | Web, desktop |

There is no third form. `core` checks the type of both without a dependency on React. The Host gives the generated `mount` of a default component one more argument, a private port that draws standard components; authors do not use it.

The author writes **one source**. For a default component `kit` builds two files from it,
because no single file fits everywhere:

| File | Contains | Used by |
| --- | --- | --- |
| `web` | A generated `mount`, its own React and the bridge to the application's components | Any web application, also with Vue or another React version |
| `shared` | Only the author's code; React and `core/ui/react` come from the program that runs it | Phone, `host/describe`, an application's own React tree |

- Both are in one package under one digest, and `kit check` runs the same scenario on both.
- The manifest records the accepted range of React for `shared`, taken from the author's
  development dependency, for example `>=19.3 <20`. If the program has another version, the
  description is used on a phone and the `web` file on the web.
- A view with HTML gets no phone mark; its `shared` file serves only React on the web.

### The set

| Group | Kinds | Without an implementation |
| --- | --- | --- |
| Base | `stack`, `row`, `text`, `action`, `field`, `list` | On the web the simple look from `host/dom`; elsewhere these six are required |
| Composite | `section`, `card`, `form`, `tabs`, `table`, `image`, `status` | On the web the simple look; elsewhere the platform unfolds it into base kinds |

- `field` has the types text, long text, number, date, choice and switch.
- `stack`, `row`, `section`, `card`, `form` and `tabs` take the author's own layout as content.
- Every composite kind ships with its unfolding. A table becomes a list of labelled
  groups, an image becomes its text. A new kind can therefore be added in any release.

The set stays small on purpose: each kind is work for every application. What it does not
have, the author writes in HTML with [shared styles](#shared-and-separate-styles), so a missing
kind never blocks a plugin.

### Rules of a component

- Meaning first: `tone: "danger"`, `gap: "small"`. Where that is not enough, a color or a
  number is allowed, see [parameters](#parameters). Class names, CSS text and icons by library
  name are refused by types and schema.
- The implementation receives plain prepared properties: `label`, `value`, `error`,
  `busy`, `onPress`, `onChange`. It does not know about plugins or messages.
- **What the user is typing belongs to the client.** The platform keeps the text and ignores
  late answers of the plugin, once for all frameworks. In a probe with a plugin that answered
  after 60 ms, typed letters were lost without this rule and kept with it.
  [A2UI](https://a2ui.org/specification/v0.9.1-a2ui/) uses the same division.
- Labels for actions, fields and images are required.
- Selection, sorting and the next page are data and commands, so the application may
  use its own table.
- Component properties are data, functions and content. Framework contexts, element references
  and functions that return markup do not cross the border. `near` in
  `ctx.ui.open` accepts a standard component.

`checkBlocks(create, press)` takes the component factory and the browser driver’s keyboard action. It runs an application's implementation in a real browser:
each kind appears, has an accessible name, works from the keyboard, and shows
errors, waiting, long text and right-to-left text.

### Parameters

| Component | Parameters |
| --- | --- |
| `stack`, `row` | `gap`, `padding`, `align`, `justify`, `grow`, `wrap`, `background`, `border`, `radius`, `minWidth`, `maxWidth` |
| `text` | `size`, `weight`, `color`, `align`, `lines` |
| `action` | `label`, `onPress` or `run`, `icon`, `iconOnly`, `tone`, `size`, `busy`, `disabled`, `look` |
| `field` | `label`, `value`, `onChange`, `type`, `options` for a choice, `hint`, `error`, `placeholder`, `disabled`, `readOnly`, `size` |
| `list` | `label`, `empty`, `onMore`; content, where each child with a key is a row |
| `section` | `title`, `hint`; content |
| `card` | `title`, `onPress`; content |
| `form` | `submitLabel`, `onSubmit`, `busy`, `error`; content |
| `tabs` | `items` with `id` and `label`, `value`, `onChange`; content of the current tab |
| `table` | `label`, `columns` with `id`, `label`, `align`; `rows` with `id` and `cells` of text or numbers; `sort`, `onSort`, `onRowPress`, `onMore`, `empty` |
| `image` | `source`: a file of the plugin or an allowed address; `label`, `width`, `height` |
| `status` | `label`, `tone`, `progress` from 0 to 1 |

Values: `size` is `small`, `medium` (default) or `large`; `tone` of an action is `neutral` (default),
`primary` or `danger`; `tone` of a status is `neutral` (default), `success`, `warning` or `danger`;
`gap`, `padding` and `radius` are `none`, `small`, `medium`, `large` or a number; `align` is `start`,
`center`, `end` or `stretch`; `justify` is `start`, `center`, `end` or `between`; `weight` is `normal`
or `strong`; `icon` is a name from a short list in `core/ui`.

- `look` changes one component: `background`, `color`, `border`, `radius`. Spacing is a step
  (`"small"`) or a number. A color is a role of the theme (`"accent"`) or an own value.
- A role follows the application and its dark theme by itself. An own color does not, so it may
  be a pair `{ light, dark }`. `kit check` warns about poor contrast of an own pair.
- A parameter enters the set if web and phone can both do it and an application can apply it
  without a new component. Hover effects, shadows, transitions and grids do not pass.
  They are possible in HTML or an own component.
- `action` takes `onPress`, a function of the open view, or `run`, a prepared call as data:

  ```tsx
  <Action label="Create tasks" run={ctx.prepare(createIssues, { meetingId })} />
  ```

  `ctx.prepare` has the types and permissions of `ctx.call` and executes nothing. An operation that is
  missing in `uses` therefore does not compile here either.
  The second form also works when the view is no longer open, for example a button in an old chat message.
  `kit create` uses it wherever the button only calls an operation.
- A new optional parameter is not a breaking change. An application that does not know it draws
  the component without it, and `checkBlocks` lists what is not supported.
- `look` is a wish. The application may ignore it, for example in a high contrast theme.

The button and field of our `ui-tamagui` already have nearly all of these parameters. It
deliberately has no own colors; `look` needs an addition there or a second button in the
application's table.

### Special components of one application

An application may add a component that has no general meaning, in the same way:

```tsx
// @acme/plugin-kit: only the declaration, no code of the application
export const board = defineComponent("acme/board", Type.Object({ columns: Type.Array(Column) }))
// in a plugin
const Board = component(board)
```

- `@acme/plugin-kit` is the small public package of the application: places, spots,
  capabilities, such declarations and `theme.css`. It follows semantic versions. In our
  applications the public API check of Engineering Foundation refuses a breaking change
  without a new version.
- `kit check` records in the manifest which special components a view uses. In another
  application the Host skips this view before loading it and takes the next one.
- An unfolding makes such a component work elsewhere too. It is optional.

An earlier draft let plugins import ready components of the application with one shared React
copy. It is dropped: it needed a view for each application, tied plugins to the application's
framework version and gave a second mechanism for the same look.

### Price

| Cost | Answer |
| --- | --- |
| One adapter for each framework | About 50 lines for plugins and 100 for applications; only used ones exist |
| Every application implements the set | On the web it starts with zero, and improves the look kind by kind |
| Fewer parameters than in a real library | `look`, own HTML with shared styles, a special component, or an own library |
| One layout may look odd in a very different application | Spacing comes from the theme; the author may add a separate view |
| HTML does not work on a phone | Layout from `stack`, `row` and `text`; HTML only where the author wants it |
| A change of the set concerns everybody | Kinds and optional properties are only added. A removal is a breaking release of the contract, found by `kit check` |

[Shopify](https://shopify.dev/docs/api/checkout-ui-extensions/latest) works in this way in its
checkout: an extension uses components of the platform, which appear as native elements of the
checkout. Arbitrary HTML is not allowed there, because extensions run in a worker without a
page. Here it is allowed while plugins run in the page.

### Help for applications

| Application gives | Work | A plugin gets |
| --- | --- | --- |
| Nothing | - | Working components with a simple look |
| Theme | One file that maps its variables to the standard names | The right colors, font and spacing in any view |
| Its styles in a layer | One line, see [shared styles](#shared-and-separate-styles) | Plain HTML that already looks like the application |
| Implementations | One table | Buttons and fields that are the application's own |

The color names are the nine roles of `@agent-teams/ui-theme`: `surface`, `panel`, `text`,
`muted`, `accent`, `onAccent`, `border`, `focus` and `danger`. In CSS they are
`--plugin-accent` and so on. The names are repeated in the contract, so an outside
application installs nothing of ours for them.

For our own applications UI Foundation can offer this table ready, made from its Tamagui
components: `components={tamaguiComponents}`. Then nobody writes the same button table in each
of our products. Plugins never see that package, so ADR-0002 of UI Foundation, where
`ui-tamagui` is not a plugin contract, stays valid. It needs a decision there and is
wanted by the first real application; until then the Workspace fixture has its own table.

### Evidence for one view

A probe built one view once, with React 18, its own grid, an SVG drawing and four abstract
components. The same file ran in an application with React 19, in one with Vue 3 and in one
that implemented nothing, in Chromium, Firefox and WebKit.

- Text, cursor and focus stayed during typing, also with a slow plugin; the theme
  followed the application; a field belonged to the author's form with `shared` styles.
- The plugin's own layout stood correctly inside the application's card, and key events reached
  the plugin.
- With `own` styles the author's careless `button {}` changed only the author's buttons. The
  application's button stayed outside the shadow root, connected by a slot, and kept its look.
- 500 components appeared in up to about 150 ms on a busy machine, and nothing
  remained after closing. The adapter took 0.8 KB compressed.

The view also ran in no application of real size. Screen readers, input methods for Chinese or
Japanese, React Native and real component libraries were not covered.

## Phone

A view made only of standard components works in React Native without changes. The phone
application gives the same table with its own components; with Tamagui it is the same code as
for its web version. HTML elements do not exist there. `kit create` therefore
prepares files in which `<div>` does not compile. A view with HTML is marked as web only in the
manifest, and the phone takes the next view or skips the contribution with a reason.

What remains is how the view gets to the phone. For installed plugins the choice below is
provisional and stays open in
[OD-005](../../open-decisions/OD-005-installed-plugins-on-a-phone.md):

| Way | How | Limits |
| --- | --- | --- |
| Built in | Compiled into the application, as our own plugins | A new version of the application for each change |
| Described (provisional choice for installed plugins) | The view runs in the Host on a server or desktop; the phone receives a description as data and draws it with its components | Needs a connection; each press goes to the Host and back |
| Code on the phone | The phone loads the view's file and runs it with its own React | Same major version of React; rules of the stores |

The author writes the same view for all three. In the third way the Host first compares the React
version from the manifest, and uses the description if it does not fit.

Rules of the stores decide about the third way:

- Apple's [guideline 2.5.2](https://developer.apple.com/app-store/review/guidelines/#software-requirements)
  does not let an application "download, install, or execute code which introduces or changes
  features or functionality of the app". Guideline 4.7 allows "HTML5 and JavaScript mini apps" and
  "plug-ins" that are not in the binary, with conditions: among others an index of them, consent
  for sharing data, and no native platform interfaces for them without Apple's permission. Whether
  a view drawn with native components falls under this permission is not clear from the text.
- [Google Play](https://support.google.com/googleplay/android-developer/answer/16559646) forbids
  downloaded native code. Interpreted JavaScript is possible if it does not allow violations of
  its policies.

So code on the phone is an option of an application, off by default, and not part of the
first delivery. An application takes it only after its own check with the store. A description is
data, but the application still answers for what plugins do.

### Description

The Host runs the view with a small React renderer that produces data instead of pixels:

```json
{ "kind": "action", "id": 7, "props": { "label": "Save", "onPress": { "call": "onPress" } } }
```

- This is not a second way to write a view. The author does not see it. The same description
  serves a phone, a terminal and later isolated plugins.
- [Raycast](https://www.raycast.com/blog/how-raycast-api-extensions-work) used this model:
  extensions in React, own reconciler, native macOS views.
- Text being typed stays on the phone. After a lost connection the view opens again; unsent text
  is kept by the client, other state of the view is not.
- An open view uses memory in the Host. It is closed with the screen, after a pause, and by
  a limit for each user.
- Only standard components can be described. Rows of a list have keys, so focus, selection and
  text survive an update.

### Evidence for the phone

A probe built one view as the `shared` file, 1.6 KB, and used it in four programs with React:

| Where | Result |
| --- | --- |
| iPhone simulator, iOS 26.3, Expo 58, React Native 0.88, Hermes, real `ui-tamagui` components | Code loaded at run time: works |
| The same phone, view running in Node, only data sent | Works, looks the same |
| Web version of the same application, both ways | Works, looks the same |
| Ordinary web page with plain HTML components | Works |

A Vue application cannot use this file. A further probe built both files from one source: the `web`
file worked in applications with React, Vue and no implementation in three browsers, the `shared`
file gave the same content through the description. The same `shared` file then worked on an iOS
simulator and an Android emulator, as code and as a description.

Checked in each: an error during typing, a disabled button, an own color, saving and clearing. A `<div>`
and an unknown color name did not compile. Input was given by the program and not by a finger.
Not checked: a real device, a store build, a slow network, long lists,
gestures, screen readers.

### Existing formats considered

| Option | Decision |
| --- | --- |
| Small own set of 13 kinds | Chosen. Typed by the same schemas as places; permissions and opened lists fit in |
| A2UI | Not a dependency now. It has renderers for several platforms, but `@a2ui/web_core` had breaking changes in each of 0.16, 0.17, 0.18 and 0.19 and brings its own expressions and binding. Names stay close, so an adapter remains possible |
| Adaptive Cards | The idea of a fallback for unknown elements is used; the card model is too narrow for pages |
| Remote DOM | Needs plugin code that draws remotely; revisit with isolation |

## Next to an element of the application

Not every contribution is a tab or a panel. Often a small button or mark belongs beside an
existing element. The application marks such an element once:

```tsx
export const reportTitle = definePoint("acme/reports/title", {
  kind: spot, input: Type.Object({ reportId: Type.String() }),
  at: ["before", "after", "around", "instead"],
})
// in the application
<Spot point={reportTitle} input={{ reportId }}><h2>{report.title}</h2></Spot>
// in a plugin
reportTitle.add("edits", { at: "after", uses, view: () => import("./edits") })
```

The element inside `<Spot>` is its **default content**, like the content of a `<slot>` in Vue. It
belongs to the application and is shown when no plugin replaces it.

| `at` | Result |
| --- | --- |
| `before`, `after` | The contribution stands in the same row or text as the element |
| `around` | The plugin draws around the element. The element remains the application's: same styles, state and events. Several wrap each other in the usual order |
| `instead` | The plugin's view replaces the default content. Only if the application lists it; the user chooses one, as with `replace` |

Rules of `instead`:

- The default content stays until the replacement is ready, and returns when the plugin fails,
  is disabled or removed. A plugin in place of a title never leaves an empty title.
- While it is replaced, the default content is not mounted. The application keeps nothing in
  it that must survive.
- `before`, `after` and `around` of other plugins continue to work with the replacement.
- An application does not list `instead` for elements that a user needs for safety, such as
  payment, consent or the way to disable plugins.
- `<Spot>` may be empty. It is then an ordinary point for additions and takes no size.

A probe checked the change, a failure at once, a failure later and the empty spot in three
browsers.

How an application marks an element, in three steps:

1. Declare the spot in its plugin package, as above. The name and `input` are the contract.
2. Wrap the element. In React and Vue this is `<Spot>` with the element inside. On any other
   page it is one call: `attachSpot(element, reportTitle, { reportId })`.
3. Turn on `showSpots()` during development. It outlines every spot with its name and
   `input`, so a person or an agent sees what can be extended.

Discourse has used the same model for years: named
[outlets around existing elements](https://meta.discourse.org/t/357799) with content before,
after or instead, and markers for them in its developer toolbar. Unlike there, `input` is typed
here, and several plugins may wrap one element.

Worth marking first: the page title, a row of actions, a row of a list, a form field, an empty
state. A spot is not needed where a list of tabs or menu items already is a place.

- A spot without contributions adds no element with a size. A spot adds neighbors, so the
  application does not rely on `:first-child` or `:last-child` there.
- Where HTML allows only certain children, such as a table row, the application marks the
  content of a cell.
- On a phone `before`, `after`, `around` and `instead` take views made of standard components.

A plugin cannot choose an arbitrary element with a CSS selector. That would need no work in
the application, but every redesign would silently break plugins.

## Above other elements

Menus, windows and side panels are opened through one service:

```ts
ctx.ui.open(historyWindow, { as: "window", input: { subject } })
ctx.ui.open(historyMenu, { as: "menu", near: button })
```

- The Host opens them in the browser's top layer. They are not cut by a card with
  `overflow` and need no `z-index`. On a phone the application supplies its own sheet.
- The Host owns the order, focus, Escape, return of focus and closing with the plugin.
- A question of the Host is always raised above windows of plugins, also when a plugin opens
  one later. This keeps honest plugins in order and is no protection from hostile code.
- A plugin's menu inside the application's menu does not close it; this is why a plugin does
  not call `showPopover` itself.
- One view can fit several forms. The author lists them, for example
  `as: ["panel", "window"]`, the user picks, and the Host remembers it.

## Own components

```ts
export async function mount(element: HTMLElement, ctx: HistoryCtx) {
  const root = createRoot(element)
  root.render(<History ctx={ctx} />)
  return () => root.unmount()
}
```

The plugin brings its framework in its package. `ctx.ui` is the only connection to
the page:

| Field | Use |
| --- | --- |
| `root` | Where the library should look for styles and focus |
| `styles` | Where a library may insert styles |
| `overlay` | Container for the component's own menus and dialogs |
| `theme` | Colors, spacing, font, dark mode, direction, language, reduced motion; also CSS variables |
| `open` | Asks the application to open a window, panel or menu |
| `place` | Shows contributions of this plugin's own place inside the component |

The plugin does not use `document.head` or `document.body`.

### Shared and separate styles

The author chooses one of three ways; the application may forbid some of them.

```ts
projectTabs.add("history", { title: "History", view: { load: () => import("./editor"), styles: "own" } })
```

| `styles` | What it means | Good for |
| --- | --- | --- |
| `shared` (default) | The application's styles also apply inside. The plugin's own styles stay in its place | Own layout with standard components, small additions |
| `own` | Separate styles: only the theme and the public sheet of the application come in | Own design, a component library |
| `frame` | A separate document in a rectangle | A library that changes the whole page |

**Shared** means no copies: a plain `<button>` takes the shape and font of the application,
and follows its next redesign without a release of the plugin. The packer makes this safe for
neighbors:

1. every selector of the plugin works only inside its place and stops before the wrapped
   element of the application, before another plugin and before a standard component;
2. the author's content **inside** a standard component is again a place of the plugin. The bridge
   marks it, so `<p>` in a `<Section>` gets the plugin's styles, and the title of that section
   does not;
3. animation and font names, and classes from `*.module.css`, get the plugin's name, so equal names do not meet. A plain class keeps its name: rule 1 holds it inside;
4. `body {}`, `:root {}` and changes of the page from code are refused by `kit check`.

The application does one thing: it puts its styles into a CSS layer, for example
`@import "app.css" layer(app)`. Then the plugin's own rule wins inside its place without
`!important`.

A probe in Chromium, Firefox and WebKit checked plain `@scope` against these rules. Plain
`@scope` recolored the wrapped title and a button of another plugin, mixed equal class and
animation names, and lost to a more specific rule of the application. With the rules all
eight checks passed.

A second probe covered content inside components: HTML and CSS in a `Section`, in a `Stack` inside
it, and another plugin inside that, in applications with React, Vue and no implementation, in
the same three browsers. Without the mark of rule 2 the plugin's styles did not reach the content.
With it all eight checks passed for `shared` and `own`.

Limits:

- The rules need `@scope`. In a browser engine without it the Host uses `own` instead. For this
  the package keeps the plugin's styles as a separate file, prepared by rule 3 and **without**
  `@scope`. The Host reads this text and either wraps it in `@scope` for `shared` or puts it into
  the separate root for `own`. Styles that are only inserted into the page cannot be moved there.
  A probe that hid `@scope` support passed all eight checks in three browsers. An earlier
  draft promised rewritten selectors there; they cannot express "the nearest border" and
  are dropped.
- A selector does not reach across a component: `.outer p` does not find a `<p>` inside a
  `<Section>` in `.outer`. The author puts a class on the element itself.

What remains: the application's redesign changes the plugin, which is the purpose but can
surprise; styles that a library adds from code while running are not seen by the packer, so
such a library uses `own`. If an application cannot use a layer, its more specific rules win,
and the author sees that in `kit try`.

**Own** has no box either. A frame is always a rectangle, but a shadow root is not: its outer
element gets `display: contents`, so the plugin's button becomes a direct member of the
application's row.

A probe put a careless plugin (`button {}` and `h2 {}` in its styles) into a toolbar, around
a title and into a card that cuts its content, in the same browsers:

| Way | Application's look | Plugin's button in the row | Menu and window |
| --- | --- | --- | --- |
| Directly on the page | Its buttons and titles changed | Fits | Work |
| `shared`, prepared by the packer | Kept | Fits, follows a redesign by itself | Work |
| `own` | Kept | Fits: same height and spacing | Work, not cut |
| `frame` | Kept | A rectangle of fixed size | Locked inside the rectangle |

All three keep the look apart. None protects from hostile code.

Standard components stay outside the shadow root and are connected with a slot. So they keep the
application's look, and the plugin's styles do not reach them. The author's content inside them
gets the plugin's styles again. Contributions of other plugins are connected in the same way.

With `own` the Host puts into each root:

1. the application's **tokens**: colors, spacing, radius, font as CSS variables, which
   follow a theme change by themselves;
2. the application's **plugin sheet**: a small public style sheet, so that a plain
   `<button>` or `class="app-button"` looks like the application;
3. the plugin's own styles, which win over the sheet.

Token and class names are a public contract of the application. Its internal classes and page
structure are not.

Limits of `own`, handled by the packer or stated in the author guide:

- `@property` works only from the document. Without moving it, shadows made with such
  variables disappeared in all three browsers; after moving they returned. Tailwind 4 uses
  this. The packer moves it, and font declarations, to the document under names of the
  plugin.
- A plain field inside is not a part of the application's `<form>`. A plugin sends values with an
  operation.
- A label and its field must be in the same view, because IDs do not cross the border.

### A place inside an own component

```ts
const close = ctx.ui.place(panels, entryPanels, { entryId })
```

Any plugin can open tabs, panels or actions inside its own component, and other plugins
fill them with their views, to any depth. Each nested component has
its own shadow root, permissions and error area. Closing the outer one closes the inner
ones first. A plugin can show only places that it opened. In a view from standard
components the same is `<Place point={entryPanels} input={{ entryId }} />`.

A probe nested React, Vue and plain DOM components from three plugins in Chromium,
Firefox and WebKit: styles did not mix, clicks reached each level, a failed neighbor did
not affect others, and closing went from inside out. Tab order was correct in Chromium
and Firefox; it was not checked in WebKit.

### Large component libraries

A probe mounted one button and one dialog from five libraries: MUI 9.6,
Mantine 9.9, Radix 1.9, Element Plus 2.14 and Vuetify 4.4, in Chromium, Firefox and
WebKit.

| Attachment | Result |
| --- | --- |
| Directly on the page | All drew correctly. Mantine and Vuetify changed `body`, headings and other application elements |
| Shadow root, library as is | All five lost button styles; four put the dialog outside the plugin area |
| Shadow root, library connected to `ctx.ui` in 3-10 lines | Four worked fully. Vuetify still wrote its theme into the page and lost its main color |
| Separate frame | All five worked without changes |

Decision:

- The author of a view with such a library writes `styles: "own"`, and `kit create` writes
  the 3-10 lines that connect it.
- Views of plugins built into the application are part of its build and use its framework
  copy, theme and styles. `<Place>` draws a default component directly in the application's own
  React tree.
- The application may limit the choice:

  ```ts
  createPluginHost({ allowStyles: (plugin) => (plugin.trusted ? ["shared", "own", "frame"] : ["own", "frame"]) })
  ```

  If the author's way is not allowed, `own` is used, then `frame`.
- If `kit check` finds that a component does not work there but works in a frame, it
  records that in the manifest and the Host uses a frame. The plugin source is the
  same. The frame is used here for compatibility and is not presented as protection.
- The packer adds `:host` next to `:root` in styles and sets constants that browser
  bundles expect, such as `process.env`.
- A dialog inside a frame cannot leave it. Large dialogs use `ctx.ui.open`.

The probe covered one button and one dialog per library on one Mac. Tamagui,
Tailwind, drag and drop, screen readers and Safari on devices were not covered.

### Limits of own components

- On a phone an own component does not work. A contribution without a view from standard
  components is skipped with a reason.
- Inside a frame only described views of other plugins can be shown, because a component cannot
  cross the frame. Others are skipped with a reason.
- Each installed plugin carries its own framework copy. `kit check` reports the size.
- Keyboard shortcuts are commands declared in the manifest, not listeners on the
  page.

## First places

| Place | Contribution |
| --- | --- |
| Page | Route with a title and icon |
| Command | Action for the command palette and shortcuts |
| Settings section | Form |
| Overview widget | Card |
| Side panel | Panel for the open object |
| Object menu | Action for the object |
| Notification | Message with an action, raised with [`notify`](needs-permissions-and-commands.md#notifications-and-commands) |

A new place appears only when our own fixture plugin uses it, it has one owner, and
its empty and overfull states are defined. A list without a place stays closed. The
user can hide and move contributions. Excess items go under "More" without starting
their code.

## Failures

| Situation | Result |
| --- | --- |
| Component throws or never finishes loading | Plugin name, "repeat" and "disable" in its area |
| No component for a kind | The simple look on the web, unfolded into base kinds elsewhere |
| The application's implementation throws | The simple look for that component, and the application's log names it |
| Component changes the page outside its element | `kit check` fails, unless the plugin is only for `"page"` |
| Plugin broke the main screen | The management page opens without plugin code |

## Work cards

The U labels group design topics. Use S8, V1–V4 and I8a for U3–U4,
S9, W1–W3 and I8b for U5–U7 and the web part of U10, then Y1, Y2
and I8c for U8. U9, U11 and phone evidence are deferred. Earlier estimates
do not include all integration and recovery work.

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| U1, step 2 | `core/ui`: names, properties, parameters and schemas of 13 kinds, types of both forms of a view | Drawing | 250-400 |
| U2, step 3 | Two files from one source, range of React, shared styles in the packer | Running them in a Host | 350-600 |
| U3, step 8a | `host/client` with six parts, two transports for tests | Drawing | 450-800 |
| U4, step 8a | `host/react`, seven places, order and hiding, built-in views, commands with a form, `notify` | Next.js specifics | 400-700 |
| U5, step 8b | `host/dom`: attachment with `shared` and `own` styles, theme and sheet, default look | Isolation claims | 400-700 |
| U6, step 8b | 13 kinds at run time: unfolding, form state, `checkBlocks` | Charts, more kinds | 500-850 |
| U7, step 8b | `core/ui/react` at run time, the bridge, content inside components, `defineComponent`, next view on failure | A ready component library | 400-700 |
| U8, step 8c | Spots, windows, nested places | Frame | 1,100–1,850 including integration |
| U9, later | `host/describe`: view to data, calls back, limits for open views; native table | Code loaded on a phone | 250-400 |
| U10, step 8b | Tamagui table for the web, Vue adapter, in fixtures; the table for a phone comes with U9 | Publishing them | in fixtures |
| U11, later | Frame for a view | Isolation claims | 100-300 |

## Checks

Use these checks for the supported profile. Phone and described views
belong to U9. A frame belongs to U11. Neither is a step 8 dependency.

1. The same plugin shows in React with Tamagui, in Vue with another
   library and in an application that supplied no components.
2. Text being typed, focus and selection survive an update from the plugin and an
   update of the plugin.
3. A new composite kind appears in an application built before it existed.
4. Components from four libraries work in one application and change nothing outside
   their elements.
5. Ten plugins in one place, narrow screen, keyboard only, right-to-left.
6. Questions work in React, Vue and a terminal from one state.
7. Later in U9, one view from standard components works on web, desktop and phone, built in and described. A
   view with HTML is skipped on a phone with a reason.
8. A chain of three own components from three plugins and frameworks: use, update of the
   middle one, failure and removal.
9. A built-in plugin works on the page with one React copy; the same source works in a
   shadow root.
10. A plugin's button beside the application's buttons, a mark after a title, a wrapper around
    an element and a menu in a card with cut content: the look of the application is the same
    before and after, compared by image, in three browsers and after a theme change.
11. A Host question stays above a plugin window that opens later.
12. The eight checks of shared styles pass in three browsers, also for HTML inside `Section`,
    `Card` and `Stack` and for a plugin nested there. Without `@scope` the Host uses `own`
    with the same style file.
    After a change of the application's button style the plugin's button follows.
13. One source gives two files. The `web` file works in three web applications: another React version,
    Vue, and no implementation. Typing with a slow plugin, theme change, content inside a
    component, `shared` and `own` styles are covered. Later in U9, the `shared` file gives the same content through
    `host/describe` and on a phone, and is refused with an unfit React version.
14. A view with a special component is skipped in an application that lacks it, before its code
    loads, and the next view appears.
15. `instead` returns the default content after failure, disabling and removal.

16. Cancel watch 1 with stop 1, repeat stop 1 and then open watch 2.
    Exactly one watch remains and no connection error occurs.
17. Reinstall with the same version while an old call, mount and file read
    are pending. Old results cannot alter the new page or authorize a call.
18. Submit after typing, type again before the acknowledgement, then receive
    a stale echo and a reset. Preserve the newer edit in all three adapters.
19. Revoke access during reconnect. A delayed value and a previously cached
    result are both unavailable. An interrupted file transfer is discarded.
