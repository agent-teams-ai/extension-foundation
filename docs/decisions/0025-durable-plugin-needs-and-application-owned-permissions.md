---
id: ADR-0025
type: adr
status: accepted
owner: architecture/security
summary: Plugins declare every capability with limits and secret destinations, while importance, duration, area and questions belong to the application.
related:
  - ADR-0011
  - ADR-0024
approved_by: product-owner
accepted_at: 2026-12-25
---

# ADR-0025: Durable Plugin Needs And Application-Owned Permissions

<!-- cspell:words HMAC -->

## Context

The owner asked that the declaration inside plugins be designed so that plugins are
not rewritten when permissions develop. Other systems show the cost: Chrome moved
host access to another manifest field, and authors had to edit manifests; Android
keeps a compatibility mode for applications that know only the old photo permission.

## Decision

1. A plugin declares **every** capability it uses, also harmless ones, as an imported
   typed value. It may add `only`, `optional` and `why`.
2. Capabilities without a natural border, such as network, files and programs, require
   `only` from the first release and are not released without its schema and enforcement:
   exact HTTPS origin with a check of the resolved address, a folder with a mode, a listed
   program.
3. The plugin cannot declare importance, duration, area, wording, execution mode,
   wildcards or particular user objects. The Host computes effect and importance of an
   opened operation as the highest among its inner needs; the author may only raise them.
4. Secrets never reach plugin code. The plugin declares where a secret may be sent and
   the Host inserts it. The user consents to the pair of secret and address; only the user
   changes an address kept in a setting.
5. Every contribution has a name and states its own needs, operations of the same plugin
   included. A missing capability turns off that
   contribution, not the plugin.
6. A capability name never changes its meaning. A split keeps the old name as a group;
   partial consent denies the old call instead of changing its result. A rename is valid
   only inside the owner's namespace.
7. Missing information leads to stricter treatment and never to a grant. An unknown key in
   a need, a limit or a secret destination refuses the plugin.
8. Plugins see one refusal code, `denied`. The set of codes is open. A list is either
   complete or explicitly incomplete, as two different types.
9. One Host function decides on user, plugin, object, chain and limits, before any plugin
   code and again when a wrapper changed the input. Every call has a subject named by
   the application: a person, an agent for a person, or a service account with its own limited
   rights; otherwise it is denied. Agents and services cannot answer questions. Opened operations declare inner
   capabilities, link each inner object to their input, and are checked as a whole before
   they start.
10. "Reads this, sends there" pairs are counted for the whole plugin and through called
    plugins. A new pair needs consent. An update asks when any item of the complete
    permission set was not covered before.
11. Taking part in someone's operation needs a grant. This includes `handle` from anybody but its
    owner: it receives the input and gives the result. It counts for permission growth, for the
    effect of the operation and for read-send pairs.
12. The Host records every activity that may change, send or run, through a port of its own with
    `append`, `query` and `prune`. A line "started" is stored first; without it nothing is
    executed. The line keeps its activity, the outer activity and revisions, so links to what was
    read before can be added without a change in plugins. Decisions of people have a separate limit.
13. State, settings and secrets belong to one person unless `for` says otherwise. Data for everyone
    counts as sent to them; data for an object is seen by those who may read the object.
14. The record holds IDs, revisions and codes, no names or values. The owner of a capability
    declares which objects it returns. The first history is simple: IDs are stored like in state and
    grants, and only those who may manage the installation see it. Before other people see it,
    the Host stores IDs as an HMAC and encrypted, asks the application for names with the rights
    of the viewer, and filters before anything reaches the client.
15. `kit check` tests each plugin with every need refused, absent and incomplete.

## Consequences

- Eight kinds of permission change need no plugin edit; a changed meaning does.
- Authors write a little more: harmless needs, `uses` at each contribution, addresses and
  secret destinations. `kit create` writes most of it.
- Counting pairs for the whole plugin names some flows that never happen. Users see a few
  extra sentences instead of missing a real one.
- Some services that sign requests with a secret wait for a Host operation.
- Each changing operation costs two history writes, and history that cannot be written stops
  changes. The application implements one more small port.
- In process these rules guide honest code and do not stop hostile code.

## Rejected alternatives

- Permission strings in the manifest: mistakes are found late and limits have no type.
- Declare only sensitive capabilities: the Host could not find affected plugins when a
  harmless one becomes sensitive.
- The author sets importance: a dangerous plugin would call itself harmless.
- One list of needs for the whole plugin: a later contribution would silently get all of
  them.
- A mark such as `restricted: true` on lists: easy to overlook, and the plugin then acts on
  half a list.
- History only after the action: a crash or full disk would leave a sent message without a trace.
- History with names and values: it would become a second store of personal data that ignores
  the rights of the application.
- A policy language now: grants cover known needs; it can stand behind the same
  function later.
