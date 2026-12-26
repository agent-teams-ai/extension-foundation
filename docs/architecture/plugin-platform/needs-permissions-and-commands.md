---
id: architecture.plugin-platform-needs-permissions-and-commands
type: architecture
status: proposed
owner: architecture/security
summary: A durable declaration of what a plugin needs, the application-owned permission decision, user questions and installation areas.
related:
  - ADR-0025
  - ADR-0011
---

# Plugin Needs, Permissions And Commands

<!-- cspell:words Loro HMAC -->

## Purpose

A plugin states what it uses. The application decides whether it may. The plugin
part must survive years of changes in the application part without being edited.

## What a plugin declares

```ts
export const needs = defineNeeds(
  projects.read,
  slack.send.with({ optional: true, why: "Send the summary to a channel" }),
  http.request.with({
    only: { to: ["https://api.github.com"] },
    why: "Load the task list",
  }),
)
```

| Declared | Meaning | Required |
| --- | --- | --- |
| Capability, operation or open state | Imported from the contract of the application, its module or another plugin, not typed as a string | always |
| `only` | The narrowest limit the author knows, in the schema of the capability owner | when the owner marks the capability as open-ended |
| `optional` | The plugin works without it | no |
| `why` | The author's reason, shown as the author's words | no; `kit check` advises it |

**Every** capability is declared, also harmless ones that need no question today.
This is the fact the Host needs when a harmless capability later becomes
sensitive.

**Not declared by the plugin**, and rejected by the manifest schema:

- importance, duration, area, wording of the question, or who approves;
- execution mode;
- groups or wildcards such as `projects.*`: their meaning would grow with every new
  capability;
- specific user objects: the user picks them.

### Limits from the first day

Network, files, programs and "run another command" are open-ended. If a plugin
could declare just "network", a later rule about addresses would require editing
every plugin. So the owner marks them `only: required`, and the bare capability
does not compile. An application cannot register an open-ended capability without
such a schema.

| Limit | Meaning and enforcement |
| --- | --- |
| Address | Exact origin: scheme, host and port, no wildcards. HTTPS only. The Host resolves the name, checks every IP address and connects to the checked one; it repeats this for each redirect. Local, private and link-local addresses, and plain HTTP to them, are refused unless the application allows them |
| Files | `{ root, mode }`: a folder named by the application or picked by the user, and `read` or `write`. Paths are relative. `..`, absolute paths and links are refused; the check is made on the opened file, not on the text of the path |
| Programs | A program from the application's list. Free command text is not a limit and is not offered |

A Host that runs only in a browser cannot check IP addresses. Such an application sends
requests through its own server or does not offer the network capability.

An address that the user types is a reference to a setting:
`only: { to: [{ setting: "serverUrl" }] }`. Only the user can change such a setting; a
plugin has no call for it. A plugin that runs commands chosen by the user declares
`commands.run`; each command is granted when the user picks it.

### Needs of one contribution

Each contribution has its own `uses`. There is no list for the whole plugin: a second
contribution would silently receive the rights of the first. `kit create` writes the
line, and a missing need does not compile.

```ts
projectTabs.add("history", { title: "History", uses: readOnly, view })
```

- If the application has no such capability or place, only that contribution is
  off, with a reason. A plugin installs when at least one contribution works. A need that touches an object without `on` where it is required, or an open-ended one without `only`, refuses the whole installation.
- Its `ctx` contains only its own needs. State and settings of the plugin itself need no permission.
  A file that reads settings has them in its `uses`, `defineNeeds(settings)`, so that the types know
  them; the user is not asked. The plugin registers them once: `definePlugin({ settings })`.
- An operation of the same plugin is a need too: `uses: defineNeeds(refresh, hide)`. It asks the
  user nothing by itself, but its inner needs become reachable from this contribution, and the
  line shows that. Without it `ctx.call(refresh)` does not compile.
- This separates duties; it is not a wall. Contributions of one plugin share state, so
  read-send pairs are counted for the whole plugin.

### Secrets

A plugin never receives a password or token:

```ts
export const settings = defineSettings({
  repository: setting(Type.String(), { title: "Repository", default: "" }),
  token: secret({ title: "GitHub token", sendTo: ["https://api.github.com"] }),
})
export const needs = defineNeeds(http.request.with({ only: { to: ["https://api.github.com"] } }), settings)
// in a file with ctx: Ctx<{ needs: typeof needs }>
headers: { authorization: { secret: ctx.settings.token, prefix: "Bearer " } }
```

An ordinary setting is a value, `ctx.settings.repository`; a secret is only a reference.

The Host inserts the value into the request and only for the declared addresses. For a
server typed by the user, write `sendTo: [{ setting: "serverUrl" }]`. Both forms are in the
manifest.

The user agrees to a **pair**: this secret to this address. Filling the settings form is
that agreement, and its button names both. When the user changes the address, the form asks
again before the secret goes there. An update that changes the address or its default
also asks.

Settings and secrets belong to the person who entered them, as state does. `for: "everyone"` in the
options of one field, also inside `secret({ ... })`, shares its value in the area. A shared installation may therefore have a token for each member, and nobody
acts with a foreign one by accident.

The value goes to a separate secrets port of the application, which encrypts it. It is never
in the installation record, in history or in a message to the client. The application decides
how it is entered: a form, or a private page if its interface is a public chat. Signing in at
another service (OAuth) will be a Host operation later.

If plugins read tokens now, forbidding it later would break them. Signing with a
secret is not supported in the first version; it will be a Host operation, so
existing plugins are unaffected.

### Saving settings

H2 changes `settings/application/use-cases/save.ts`, `secret.ts` and
`remove.ts` together. Show separate personal and shared sections and save
one owner at a time. Resolve ownership from the installed declaration and
authenticated person. Check `host/manage` for the shared section. Reject
a mixed request, invalid value or changed consent before any mutation,
including a vault write. The client displays the exact effective origins
and the Host re-evaluates them. Warn before changing a shared address that
personal tokens bound to another address will become unavailable. Each
person must approve the new destination independently.

1. Ordinary values need one conditional save. Keep address and secret
   changes together for a single owner. Serialize competing changes for
   that owner and revalidate the relevant destination revision.
2. Before a secret put, record a bounded intent with a fresh reference,
   expected record identity and operation ID. Keep the old binding live.
   The vault alone receives the secret. No stored diagnostic, intent,
   history or reply may contain the secret text.
3. Publish the approved values, new references and pending retirement of
   displaced references together in the same conditional record. After
   definite rejection retain the old binding. After a lost reply recover
   using the original intent and selected references. A failed read is
   inconclusive. Never delete a possibly active or still arriving value.
4. Retry idempotent vault removal for unheld references on open, save and
   uninstall. Include staged and retired references in deletion. Keep the
   last cleanup obligation until completion, including a late put. Bound
   pending work and report pressure instead of silently dropping it.
5. For a future combined Save require conditional publication of both
   owners together after both revisions are compared. Add that operation
   only when a consumer needs it. Sequential saves cannot promise atomicity.

Exercise lost replies before and after commit, failed deletion, restart,
a missing displayed origin, a mixed-owner request and remove during
recovery. Require one approved active pair or a visible refusal, eventual
removal of retired references and no expansion of consent.

#### What to do after a failed save

For one owner the settings record already names active references. Keep
its bounded pending and retirement information there. An intent records
the intended names and fresh opaque references. It is not a second copy
of the form. Never record tokens or unredacted vault exceptions.

| Observation after saving a new token | Action at the settings owner |
| --- | --- |
| Cannot reserve an intent or retirement space | Reject before putting a secret. Leave the old binding untouched |
| Intent confirmed, no put could have started | Cancel this intent conditionally. Retain the previous values |
| One of several puts fails or might still complete | Publish none of the new bindings. Keep all new references discoverable until their writes are excluded or complete. Retire them together |
| Shared origin changed after the user saw the form | Recompute against the new effective settings, refuse stale consent and show the new address. Never redirect the token automatically |
| Reply to publication lost | Read the selected record and intent. If the exact new binding won, preserve it and retire displaced references. If a competing write won, retire only references proven unselected |
| Vault deletion fails after publication | Keep the new binding usable. Resume retirement from the same record. A retry cannot replace an active secret |
| Uninstall races a put | Close that lifetime to new saves and retire its credentials. A late put remains an obligation until completion or an adapter fence rules it out |

A vault offering only put, get and remove cannot prove that an outstanding
put will never arrive. In the local fixture join the actual write before
declaring cleanup complete. A persistent profile must state what excludes
the former writer on restart. If neither is possible, expose pending
cleanup and withhold the stronger guarantee. No polling interval proves
that a missing value can never arrive.

For example, a manager changes a shared server from A to B. Alice's
existing reference was approved for A. Saving the shared URL cannot send
Alice's secret to B or grant the manager access to it. Alice sees B in
her own form. If the server becomes C before her save, reject that save
and show C. Do not automatically undo the shared change or transfer the
draft to another account.

### Operations that a plugin opens

An opened operation declares what it does inside and which object it touches:

```ts
defineOperation("acme/projects/create-task", {
  input, output,
  object: "projectId",
  allow: ["check", "observe"],
  uses: [github.issues.create.on({ project: "projectId" })],
})
```

`on` links the inner object to a field of the input or to a setting. The key is the input field
that the inner contract names in its `object`; the value is a field of the outer input. It is data, so the
manifest contains it. If the caller asked about project X, the Host will not let the call
reach project Y.

**Every** operation states its own object: `object: "projectId"`, a list of fields, or
`object: "none"`. Without it `defineOperation` does not compile. These fields are the keys for
others: an operation that calls `createTask` inside writes `createTask.on({ projectId: "project" })`.
The same holds for a request without own code, and its handler links the field to the real
object. `kit check` refuses an inner `on` that uses an input field missing in `object`.

`on` and `with` may follow each other in any order, for example
`slack.send.on({ channel: "channel" }).with({ why: "Send the summary" })`. `with` never removes the
duty to write `on` or `only`. In `uses` of a contribution, which has no input of an operation, `on`
is not written.

- An inner need that has an object and no `on` is an error in the types, in `kit check`
  and at installation. The same holds for an inner operation of another plugin whose own
  needs have objects.
- An operation that really works on all objects writes `.on("every")`. Then both the
  caller and the plugin need permission for everything.
- A replacement declares its own `uses` by the same rules.

#### Effect of an opened operation

The author does not state how dangerous the operation is. The Host takes the highest
`effect` and `importance` among its `uses`, through all inner operations, and through the
handler or replacement that is active. Without a handler the operation is `unavailable`. The order is `read`, `change`, `send`, `run`. Reasons:

- a plugin must not call its sending operation harmless;
- an update deep in the chain raises the level everywhere without edits.

The author may only raise it with `raise`. An operation starts at `change`, because it can
always write its own state. With `readOnly: true` it starts at `read`, and the Host then
gives it read-only state and refuses `uses` above `read`.

### Notifications and commands

`notify` is a capability of the platform, declared like any other:

```ts
uses: defineNeeds(notify)
await ctx.notify({ to: "me", title: "Summary is ready", open: summaryPage.link({ meetingId }) })
```

Capabilities of the platform stand directly on `ctx`; those of an application stand under its name, as
`ctx.projects.read`. An application cannot register a name that `ctx` already uses.

The application delivers it: inside, through the system or as a direct message. `to: "everyone"` means
the area and counts as sending. The same port tells a person that an important question is
waiting, if it came from background work.

A command for the palette or a chat names an operation. If its input is not known from the open
object, the application asks for it with a form made from the schema:

```ts
commands.add("tasks-command", { title: "Create tasks", run: createIssues, suggestKey: "mod+shift+t" })
```

`run` is itself the declared need, so a command has no `uses`. The manifest and the permission page
show it like any other need.

A key is only a suggestion: keys of the application win, and between two plugins the user chooses.

## What a plugin sees

Any call may be refused, including a harmless one.

```ts
const project = await ctx.projects.read({ id })          // refused: the action ends, the Host asks the user
const sent = await attempt(ctx.slack.send({ to, text })) // or the plugin handles it
if (!sent.ok) showLater(sent.code)
```

| `code` | Meaning | `retry` |
| --- | --- | --- |
| `denied` | No permission, whatever the reason | `after-grant` or `never` |
| `unavailable` | The application has no such capability | `never` |
| `limited` | Too many calls | `later` |
| `cascade-limit` | Plugins kept starting each other | `never` |
| `timeout`, `cancelled` | The call did not finish | `later` |
| `failed` | The owner's own coded error in `detail` | per owner |

The list may grow, so the type keeps an open string and a plugin treats an unknown
code as `failed`. Reasons and wording stay in the application.

A list has two forms, and the type makes the author look at them from the first day:

```ts
type Listed<T> = { complete: true; items: T[] } | { complete: false; visible: T[] }
```

An optional mark would be overlooked, and a plugin would then delete or count by half a
list. `complete: false` means that the plugin's grant hides something. What the user may not
see at all is left out by the application and is not reported. Pages use a separate `next`.

## What the capability owner declares

| Field | Example | If missing |
| --- | --- | --- |
| `effect` | `read`, `change`, `send`, `run` | treated as `run` |
| `importance` | `ordinary`, `important` | treated as `important` |
| `object` | type and input field of the object that the call touches | permission for everything |
| `returns` | type, ID field and revision field of the objects in the output | history shows "unknown objects" and an incomplete path |
| `only` | schema of limits, optional or required | no limit offered |
| `label` | localized text with parameters | capability ID is shown |

Owners change these fields without touching plugins.

```ts
export const contact = defineObject("acme/contact")

export const readContact = defineCapability("acme/contacts.read", {
  input: Type.Object({ id: Type.String() }),
  output: Contact,
  effect: "read",
  object: contact.from({ id: "id" }),
  returns: contact.from({ id: "id", revision: "revision" }),
})
export const listContacts = defineCapability("acme/contacts.list", {
  input: Type.Object({}),
  output: listed(Contact),
  effect: "read",
  returns: contact.from({ id: "id", revision: "revision" }),
})
```

- An ID that is unique only inside another object names all its parts, in order:
  `task.from({ id: ["teamId", "taskId"] })`. Grants, history and names always use the complete
  ID. A plugin links each part: `.on({ teamId: "team", taskId: "task" })`.
- Containers are not declared here. The application answers through a port which objects contain this
  one, nearest first, at any depth: repository, workspace, account. A grant for a container
  covers what is inside.
- `from` accepts only fields that exist in the schema. `revision` is optional. For a `listed`
  output the fields are those of one row.
- For `read` the returned objects count as read. For `change`, `send` and `run` the object of the
  input and the returned objects count as changed, for example a new task.
- Only the object itself or the rows of one list are described. An object nested deeper is
  returned by a capability of its own.
- An operation opened by a plugin needs no `returns`: the history links to its activity and to the
  capabilities called inside. State is an object by itself, from its ID and key.

## How it changes later

A model probe kept one manifest frozen and changed the application around it. The
rows marked "yes" passed there; the others are checked in step 6.

| Application changes | The Host does | Plugin source | Probe |
| --- | --- | --- | --- |
| A harmless capability needs consent | Finds every user of it and asks | unchanged | yes |
| New duration, area, role or company rule | New grant fields and decision | unchanged | no |
| A capability is split into two | The old name becomes a group and shows both questions | unchanged | yes |
| Only one part of the group is granted | A call by the old name is `denied`; its result type never changes | unchanged | yes |
| Permission for one object | Other objects are `denied`, lists have `complete: false` | unchanged | yes, without lists |
| A new limit appears | Asks for the wide permission and says that the author set no limit | unchanged, may narrow later | yes |
| Renamed capability | Maps through `renamedFrom`, own namespace only | unchanged | yes |
| Capability absent in another application | Turns off only the affected contribution | unchanged | yes |
| The meaning of the operation changes | New capability with a new name | **must change** | - |

Evidence from other systems: Android 14 allowed partial photo access while keeping
old applications in a
[compatibility mode](https://developer.android.com/about/versions/14/changes/partial-photo-video-access#compatibility-mode)
that temporarily grants the old permission names for the selected photos. Chrome
moved host access to a
[separate manifest field](https://developer.chrome.com/docs/extensions/develop/migrate/manifest),
so authors had to edit their manifests. Figma asks authors for
[allowed domains and a reason](https://developers.figma.com/docs/plugins/making-network-requests/).

What still forces an edit: a changed meaning, a removed field that a plugin reads,
and code that uses `directAccess`. Until the first real application, the contract
itself may also change; `kit update` then edits the plugin or names the place.

### First-day proof

`kit check` runs every plugin with each need denied in turn, with an absent
capability, with incomplete lists and with a restart between calls. A plugin that
breaks other contributions or hangs fails. Authors therefore meet these situations
before users do.

## Permission decision

A grant is: who, which capability, which object, limit, duration (`once`,
`session`, `always`), granted by whom. One function decides every call. All must
hold:

1. The current user may do it, by the application's own rules.
2. The plugin that performs the action has a grant.
3. In a chain, the caller may call the operation, and the operation declared the
   inner action.

- The Host supplies identity and chain. A plugin cannot pass them.
- An object is one item, its container, everything, or "the object that is open
  now" for a read started by the user's click.
- The decision is made before any plugin code and again if a wrapper changed the input;
  see [execution order](contract-host-and-data.md#six-actions).
- **Taking part needs a grant.** `wrap`, `check` and `observe` read the data of the
  operation. `wrap` also writes it. `change` sets constant fields from the manifest: it
  writes and starts no code, so it reads nothing. `replace`, and `handle` from
  anybody but the owner of the operation, receive the complete input and write the complete
  result; for work inside they use their own grants. A
  contribution whose grant is refused or revoked is off, and the operation shows that a
  `check` or `wrap` is off.
- **A foreign answer is never silent.** An operation with `allow: ["handle"]` waits until a
  handler has its grant. If the application or the plugin itself has a handler that works here,
  a new plugin does not take over: the user chooses.
- **A subject always exists**, and only the application names it:

  | Subject | When | Rights |
  | --- | --- | --- |
  | `person` | A call from the interface, `observe` of such a call, background work of a personal installation | Those of the person |
  | `agent` with `for: person` | An automatic agent works for somebody | At most those of that person; the application may narrow them. The history shows both |
  | `service` | An account that the application created for an area, such as its bot | Only what the application gives to this account |

  Background work of a shared installation uses the person or service that the application names. If
  there is none, or it lost access, the answer is `denied`. "The system" is never a subject, and
  there is no silent change from a person to a service. A `service` and an `agent` cannot answer
  questions: an important action waits for a person or needs an earlier "always".
- The rights port takes one subject and a list of objects and answers for each, so a list of hundreds is
  one request. No answer in time means `denied`.
- A revoked grant applies to the next call; subscriptions close.
- History keeps decisions and changes as IDs, without content, names and secrets; see
  [below](#who-changed-what-and-from-what).

### Reading and sending

The Host computes pairs "reads this, sends there" and shows each as one sentence. A new pair
is a new permission even if both parts were granted.

- Pairs are counted for the whole plugin, not for one contribution: one part can save data
  to state and another can send it.
- A plugin reads: its reading capabilities (for a group, its reading parts), and the data of
  operations in which it takes part, also as `handle` or `replace`.
- A plugin sends: its `send` and `run` capabilities, and every place to which an operation
  that it wraps can send, because a wrapper can put anything into the input.
- An operation whose author raised its effect to `send` or `run` is itself such a place.
- An operation that is answered by a foreign `handle` joins the same way: its caller may get
  everything the handler can read, and the input may go everywhere the handler sends. The
  same holds for a handler written by the application.
- State `for: "everyone"` and a notification to everyone are places to which a plugin sends.
- Calling an operation of another plugin joins both. The answer may contain **everything
  that plugin can read**, because its state is behind it. The input may reach every
  place to which that plugin sends.
- The relation graph supplies the links, so an update of any plugin in the chain
  recalculates the pairs.

This names more pairs than really occur. One path is not followed: a plugin writes data into
an application object, and another plugin later reads that object and sends it. Content is
not tracked either: inside an allowed pair a plugin may send too much. Nothing is tracked after
data leaves the Host. So the capability owner marks a text for an agent that can run programs as
`run`, and a link that opens without a login as `send`.

### Who changed what, and from what

Every change through the Host leaves a line. The author writes nothing for it: the Host
knows the plugin from its `ctx`, not from the changed object.

This is delivered in two parts. Plugins do not change between them.

| Part | Contains |
| --- | --- |
| Simple history, step 6 | Two lines for each activity: who, plugin and version, operation, changed objects with revisions, result; activity ID and the outer activity; limits by age and number; decisions of people. Seen only by those who may manage the installation |
| Extended history, [later](README.md#deferred-with-a-prepared-seam) | What was read before and the path of data, HMAC and encrypted IDs, names with the rights of the viewer, a filtered view for each person |

The text below describes both.

| The person sees | Stored in the line |
| --- | --- |
| 14:02, Anna | Time, ID of the person |
| CRM 1.4, button "Import" | Plugin ID and version, contribution ID |
| Project "Report", revision 7 to 8, or "sent to Slack" | Operation or capability ID, object ID, revisions |
| Before this it had read: contact "Peter", revision 3 | Object IDs with revisions |
| Done, failed, partly done, result unknown | Result code |

The fourth row turns a list into an explanation. The Host walks back from a line to what was
read, to the line that wrote it, and so on. The W3C
[PROV model](https://www.w3.org/TR/prov-dm/) describes provenance with the same three things:
an object, an activity that used and produced it, and who was responsible.

Questions it answers:

1. What did this plugin change?
2. Who changed this object, and what happened before this error?
3. **Where could the data in this message come from?** This covers a path that permissions
   alone do not see: one plugin reads a contact and writes it into a project, another reads
   the project, keeps it and sends it later.

The answer is "could contain", not "contains": the Host sees that a plugin read an object, not
which words it used.

#### What is written, and when

- One call of an operation, one background run or one `observe` is an **activity**. Every
  activity that may change, send or run gets a line "started" **before** it begins, and a second
  line with the result, changed objects and read objects after it. An inner capability with effect
  `change`, `send` or `run` is an activity of its own with a link to the outer one.
- If "started" cannot be stored, nothing is executed and the caller gets `failed` with
  `retry: "later"`. So nothing is changed or sent without a trace.
- If only the second line cannot be stored, the work is already done. The result goes to the
  caller, the Host tries the line again, and until then the history shows "result unknown". The
  same after a crash. The Host never repeats the operation because of it.
- Reading alone writes no line. What was read is collected **for the whole time a view
  is open** and added to each activity started from it: a person may read in the morning and press
  "Send" in the evening. For background work it is one run. More than 500 objects are stored as
  the first 500 and the mark "and more", so an incomplete list is visible.
- State written by an activity keeps its ID, so the path continues through state also after
  a restart. The path is lost if data stays in a module's memory between calls or passes outside
  the Host.
- The implementation of an application capability receives the same `origin`. The application
  can store it next to its own data, so its page can say "changed by plugin CRM".

#### What is private

- A line has only IDs, revisions and codes. No names, titles, values, texts, addresses typed by a
  person, or secrets.
- An object ID can itself be personal, for example an email address. Nobody has to judge this:
  **every** object ID is stored in two forms, an HMAC for comparing and an encrypted ID for
  showing. The Host compares lines by the first. When somebody looks, it decrypts the second and
  asks for the name. Type, revision and the IDs of plugins and capabilities stay readable.
- An application that returns a revision with an object gives exact links. Otherwise the Host
  stores an HMAC of the content instead of the revision. The keys belong to the installation area,
  so lines of different plugins can be compared, and never leave the Host.
  A plain digest would allow guessing: a short text can be tried until the digest is equal.
- This concerns the history, which is long and joins everything. Grants and state keep IDs as the
  application itself does, under the same protection, and lose them with the object.
- Names appear only when somebody looks. The application implements one port and answers **with
  the rights of the viewer**:

  ```ts
  names(viewer: Subject, objects: { type: string; id: readonly string[] }[]): Promise<(string | null)[]>
  ```

  People are the built-in type `person`. `null` means no access or deleted; the Host does not
  distinguish them, and the viewer sees "an unavailable contact" without its ID. Current names are
  shown, also for old lines.
- A viewer sees the activities done for them. All activities of a shared installation are seen
  only by those who may manage it, by the application's rule. In a path, foreign steps are
  joined into "steps without access".
- All of this is filtered in the Host. `host/client` never receives a line and then hides it.

#### How long

| Lines | Default |
| --- | --- |
| Activities | 30 days or 10,000 lines for each installed plugin, whichever comes first |
| Decisions of people: consent, refusal, revocation, choice of a handler, installation, removal | While the plugin is installed and one year after; own limit of 5,000 |

The limits are separate, so a busy plugin cannot push out the record of who allowed it.
`prune` also removes all lines of one person when the application deletes that person.

The data comes through the part `history` of `host/client`; the application draws it. Names of
changed fields, old values and undo are not in the first delivery.

A probe with three plugins answered question 3 correctly without a change in their code. It kept
lines in memory and wrote one line after the action. Two lines, durable storage,
filtering for a viewer and HMAC are not measured yet; two writes for each changing operation are
the price of a complete record.

| Library | Why it is not the base |
| --- | --- |
| `Proxy`, Immer, Mutative | They see that an object changed, not who changed it or what was read before |
| Yjs, Automerge, Loro | Made for editing one document together; the author is what the code says about itself |
| OpenTelemetry | Good for technical traces, which the Effect adapter can already send. Traces are sampled and short-lived, a user's history is not |
| PROV libraries | The model is used; no maintained JavaScript library was found |

The part that matters, a border through which every call passes, is the Host itself.

### When permissions have grown

The Host compares the complete set before and after an update, not selected fields. An
update asks if at least one item was not covered before:

| Item | Grows when |
| --- | --- |
| Capability with its limit and object | New, `only` wider or removed, `on` changed or `.on("every")` |
| Need | Optional became necessary |
| Secret and address | New pair, or a new default address |
| Read-send pair | New, also through another plugin |
| Taking part | New `handle`, `wrap`, `check`, `observe`, `change` or `replace` on someone's operation or item |
| Answer to a request | Another handler becomes active and brings a higher effect or a new pair |
| Opened operation | Higher effective `effect` or `importance`, `readOnly` removed |
| Background work | New, or more often |
| `directAccess` | Added |

If the Host cannot compare two limits, it counts this as growth. If the cause is an update
of another plugin, that update shows the question once, with all affected plugins.

### People whose data is read

A plugin may read a recording or a message of people who installed nothing. The platform
does not know them. The capability of the application checks their consent and leaves out what may
not be read.

### Limits of this protection

This decision works for calls through the Host. While plugins run inside the
application, malicious code can bypass it. Installation and permission pages say
so.

## Activity lifetime and history pages

H3 updates P2a and P3a. A one-time decision binds to the first authorized
root and exact final input. A root stays active while admitted descendants
or retained deliveries can use it. Interleaving A using X, B using Y and
A using X again must preserve A's decision without making X available to B.
Check revocation on each use. Do not evict an active binding from `add`,
`use` or capacity cleanup. Recover pending roots before pruning. Refuse a
new grant at capacity rather than expanding an existing one.

Choose the newest matching activities by their start time and stable ID.
The activity store must support finding a match on either line, then loading
its start and finish together. Give the query a stable continuation across
equal times. A bounded scan must report incompleteness and continuation.
A fixed multiple of a line limit cannot guarantee a page. Decisions have a
separate budget. Preserve a missing finish as running or unknown as appropriate.
Only managers see simple history. Viewer-specific history stays deferred.

Retain the pre-effect start record and stable activity ID. Exclude input
text from questions, grants, diagnostics and history. Pending observer
delivery may require a payload. Limit its audience, lifetime and size in
event storage and remove it when delivery is settled. Do not use that
exception to copy payloads into diagnostics.

### Recovering a claimed answer and reading history

`questions/application/records/finish.ts` can finish a claimed answer
again after a crash. The existing claim and deterministic grant IDs are
the recovery inputs. Use the same IDs for each retry. A repeated decision
must have the same audit identity. If the grant has already been revoked,
the retry may finish cleanup but cannot recreate that access. The bounded
`added` history in `grants/domain/grant-list.ts` is a cache of recent IDs.
Protect IDs still owed to unfinished claims or finish those claims before
allowing eviction. At capacity refuse additional admission with a reason.
Do not turn the cache size into a guarantee that a slow claim has finished.

For H3 change the existing history filter, store and readers together.
An activity page is ordered by descending start time with a deterministic
activity ID tie breaker. A continuation is exclusive of the last start
returned and scoped to the same area and filter. Select matching IDs,
then join finishes even when the filter matches only the finish. Use the
same ordering in the memory and persistent adapters. A page whose scan
budget is exhausted reports that it is partial, with a cursor that advances
even if the page is empty. Do not silently drop earlier starts or expose
a cursor as an authorization credential.

Example with page size two. Three activities have the same start time.
Twenty newer decision rows and one late finish precede them in storage.
Return the first two starts by the agreed ID ordering, then the third once.
A finish without a retained start cannot synthesize a new activity. A
still-open activity is running. After a restart without a corresponding
finish its outcome is unknown. A subsequent read may know more. This path
does not promise a frozen snapshot of history across separate reads.

## Questions to the user

| Action | Behavior |
| --- | --- |
| Own data, reading the object the user opened | No question |
| Ordinary | Not interrupted; the question waits in "Needs your decision" |
| Important: delete, pay, publish, new recipient, start a program | Visible window with the exact action on the button |

- Answers include session, always here, no, an eligible one-time choice and close. Closing is not a
  refusal.
- Equal questions merge. Many objects are one question. One window at a time.
- Before an operation starts, the Host checks everything that it declares as necessary
  inside. A missing permission is therefore found before the first change, not in the
  middle.
- After consent the user sees "Repeat", if nothing was done yet. The Host never replays
  an old changing action, because its data may be stale. A one-time consent is valid only
  for the same final input. If a preview of an inner call lacks any part of
  that input, including an optional field, omit the digest and never offer
  or match a one-time answer. All items must be complete and eligible.
- If a step fails or is refused after another step has already changed or sent something,
  the user sees **"Partly done"** with the list of finished steps and no "Repeat", which
  would do them twice. The caller receives the error with `done` and `retry: "never"`. The
  Host knows this inside one call with its inner calls. Several separate calls from an
  own component are separate actions.
- "Trust completely" answers yes only to ordinary questions.
- An application may raise importance, not lower it.
- Headless state and commands are in [interface](interface-and-places.md).

### Answering the question that was shown

The authenticated connection supplies the actor and area. Decode the
question, revision, answer and optional wider choice as closed data.
Allow only the offered object scope and audience, and recheck management
rights. Neither request fields nor plugin data may replace the actor, the
stored input identity or the effect. Reject obsolete revisions and recheck
permissions at use. A manager-wide decision explicitly names its audience.
Never offer one-time consent for managers or everyone. A service or agent
cannot answer, widen, save a secret or grant itself a right.

#### Decision examples for I6

| Situation | Expected behavior |
| --- | --- |
| A person answers their own complete request for a known input | Offer the allowed scopes. A once grant binds to this input and one root, including admitted descendants |
| The actor is a manager answering a request addressed to managers | Explicitly identify everyone as the audience. Never offer once. Verify current management rights |
| A manager answers on behalf of a named person | Keep the named audience unless a distinct supported wider choice was shown and approved. Record who acted |
| Look-ahead contains an unknown optional input, or the question omitted items | Do not offer once. A later real call with the complete input can ask for itself. Never silently convert a once response to broader consent |
| A second device, stale revision or edited object arrives | Reject the stale or malformed answer. Reload the current question. Never issue two grants from competing choices |
| A wrapper changes the destination object | Resolve the effective target and check rights, bindings and declared limits again before the protected effect |
| An audit start fails before an effect | No effect. Preserve the separate emergency revoke and disable paths |
| Audit completion fails after the effect | Preserve the activity ID and unknown outcome. Do not repeat the protected effect automatically |

Use a real accepted call as a positive control. For each refusal observe
both its reason and the protected boundary, such as the unchanged row,
zero outbound requests or no delivered state value. A broken adapter
that never served a valid call proves nothing about its authorization.

### Choices at installation

The installation page shows what the plugin can do, in the words of capability owners,
including read-send pairs, and offers:

| Choice | Default |
| --- | --- |
| Ask when needed, allow ordinary actions now, or trust completely | Ask when needed |
| Each optional capability on or off | Off until used |
| Area for a capability: this object, its container or everything | The narrowest that works |
| New version | Notify only. The person explicitly reviews and applies it. |

All of them can be changed later on the plugin's page. `host/client` supplies the data
and commands, the application draws the page.

## Commands and teams

An installation has an area: personal or shared. The application implements one
port: may this subject do this in this area, and for whom does background work act. The
supplied default is "one owner".

Later, with the first application that has teams: who approves shared plugins,
administrator modes, forbidden capabilities, what happens when the author leaves,
different rights of members in one shared plugin. Roles and members belong to the
application or to Management, never to the platform.

## Failures

| Situation | Result |
| --- | --- |
| Undeclared capability called | `kit check` fails; at run time `denied`, `never`, and a report to the author |
| Question answered twice from two devices | The second gets `gone` |
| Grant storage unavailable | The call is refused |
| History storage unavailable | Reading works; nothing is changed, sent or run |
| Background work without a subject named by the application | `denied`, shown on the plugin's page |
| Plugin floods with questions | Limit per plugin, then one collected question |

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| P1, step 2 | `defineCapability`, `defineNeeds`, `defineSettings`, manifest part | Decisions | in C1 |
| P2, step 6; cards P2a-P2d | Grants, decision function, three kinds of subject, containers, removed and renamed objects, chain, groups, renames | Policy language | 750-1,250 |
| P3, step 6; cards P2a, P3a, P3b | Pending questions, answers, restart; simple history: port, two lines for an activity, two limits; stored events | Drawing, field names, values, undo | 900-1,450 |
| P5, later | Extended history: path, encrypted IDs, names port, filter for the viewer | Drawing | 200-500 |
| P4, step 6; cards P4a-P4c | Address, file and program limits, secret insertion, read-send pairs also through handlers, comparison of permissions | Signing with secrets | 550-1,000 |

A separate security review of `on`, groups, foreign handlers, read-send pairs, privacy of the
history and the address and file limits
happens before step 6 is merged. Network, file and program capabilities are not released
before that.

## Checks

1. The frozen manifest of one fixture passes all eight unchanged rows of the table
   in a running application.
2. Project X was asked, the plugin tries project Y through another plugin: refused.
3. A redirect from an allowed address to another one is refused, and the secret is
   not sent. The same for a name that resolves to a local address, also when the answer
   changes between the check and the connection, and for a file link that leads outside.
4. Each row of the growth table alone causes a question. An unchanged set causes none.
5. Consent, refusal and revocation during a running call and after a restart.
6. Two devices see one list; the second answer gets `gone`.
7. A hostile fixture tries every known bypass; those that work in process are
   recorded, not hidden.
8. A wrapper without a grant is never started. One that changes the project in the input
   gets `denied`, and the operation does not run.
9. One contribution reads and saves, another sends: the pair is shown. The same through an
   operation of a second plugin.
10. A second inner step fails after the first created a task: "Partly done" names the task,
    and no second task appears.
11. Three plugins pass one value through a common object and state; the last one sends it. The
    history names all steps and the first source.
12. Background work of a shared installation whose owner left is `denied`.
13. A plugin that answers another plugin's request does not run before its grant. Its new
    sending address raises the effect of the operation and causes a question for the pair.
14. The history port fails before an operation: nothing is sent. It fails after: the message is
    sent once and shown as "result unknown". The same with a killed application.
15. Two people share an installation. The one without access to a contact sees neither its name
    nor its ID in the list, the path and the raw messages to the client. A contact whose ID is an
    email address has its name for the other person, and the address is not readable in storage.
16. A plugin with 20,000 activities does not remove the decision that allowed it.
17. A view reads an object, stays open, and sends an hour later by the test clock: the object is in
    the line.
