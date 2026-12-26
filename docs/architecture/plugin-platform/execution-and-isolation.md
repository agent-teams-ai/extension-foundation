---
id: architecture.plugin-platform-execution-and-isolation
type: architecture
status: proposed
owner: architecture/security
summary: One start port, in-process execution now, checks that keep plugins movable, and a per-plugin switch to another way of running.
related:
  - OD-004
  - ADR-0011
---

# Plugin Execution And Isolation

<!-- cspell:words quickjs -->

## Purpose

Plugins run inside the application now. The application can later choose another
way of running without asking authors to edit plugins. Which isolation to use is
not decided here; see [OD-004](../../open-decisions/OD-004-isolated-execution-of-plugins.md).

## Now

```ts
const host = createPluginHost({ run: inProcess() })
```

- One internal port: `start(plugin, onMessage)` returns `send` and `stop`.
  Permissions, schemas, deadlines and history stand before the port and are common.
- `inProcess()` behaves like a remote one: input and output are copied, `ctx` is
  created for each call, a plugin can be restarted. A probe measured about 4
  microseconds per call.
- A message has an ID, operation, input, deadline, cancellation and a result or
  coded error. The JSON-RPC 2.0 shape is used only when a message leaves the
  process.
- On a shared server only its owner installs plugins.

**This is not protection.** Code inside the application can read what the
application can read, bypass permissions and act for the user. The installation
page states this. A shared server or plugins from unknown authors must wait for
OD-004.

## Kit profiles

| Input | Permitted path | Required observation |
| --- | --- | --- |
| Inert package metadata | Validate without evaluation | A corrupt archive fails before any import. |
| Explicitly trusted local author project | Separate process, least environment, declared files and limits, explicit cooperative trust warning | A parent-only marker is absent. Invalid reports are contained. |
| Unknown project requiring evaluation | Separately qualified boundary or refusal before import | No implicit downgrade based on local Node version, filenames or a manifest declaration. |

The Host runtime range and a supported probe profile are different promises.
The review observed different network behavior on Node 24 and 26. The
[Node permission model](https://nodejs.org/api/permissions.html) cannot
establish hostile-code isolation. Use the same decision for steps and
contract imports. Keep the Notes launcher and both supported runtime lines
in the profile matrix. Record explicit refusal as refusal, never as proof
that an unsupported path works. The fixture for hostile plugins must
separate checks of mediated behavior from the known limits of co-location.

Step 9 evaluates later execution choices. The E labels in its historical
table refer to execution experiments. E1–E7 in the release plan always
mean the step 11 fixtures and publication sequence.

### Interpreting a refusal

For each path record input class, selected execution profile, code that
could execute, enforced boundary and the result of a harmless positive
control. A rejected unknown project before evaluation is the expected
result of the restricted profile. A cooperative local run shows the
author workflow only. Use deliberately harmless fixture markers to
establish absence of inherited data. No real credentials or personal
files are needed.

Keep three questions separate. Did a Host-mediated call respect its
permissions? Did the process adapter constrain its inputs, output and
lifetime? Could co-located code bypass the Host entirely? The first two
can succeed while the last remains an unsupported trust model. Describe
unqualified behavior as a limit. Never depend on a particular unsafe
behavior continuing to work. An improvement can retire a limitation only
with new evidence for the claimed scope.

## How plugins stay movable

| Rule | How it is held |
| --- | --- |
| No direct `node:*`, `process`, network, or page outside the element | Types without Node and DOM; the packer refuses direct use |
| Data only, asynchronous | Types; copying in process |
| State needed after replacement belongs to the Host or application | Exercise a fresh instance and restart with retained storage. A normal type check cannot prove this property |
| Works in another environment | Deferred step 9 probes try logic in QuickJS and the component in a frame and warn with the exact reason |
| Message and time limits | Active from the first release |

The proposed step 9 trials would demonstrate portability only. A plugin that works only in
process is valid today: isolation is not chosen, so the author gets a warning and the
manifest records it. Undeclared direct access to Node or the page is an error. The later target is for ordinary fixtures to pass without warnings. Keep explicit exceptions for the direct access example and the unsupported library.

A plugin that truly needs Node or the page writes `directAccess: "reason"` in
`definePlugin`. The user sees it, and `previewRun` lists such plugins separately,
because they may need edits later.

## Changing the way of running

The following is a deferred step 9 interface sketch. It is outside I7, I8 and K2.

```ts
const preview = await host.previewRun(quickjs())
preview.ready        // needs are covered and the trial run passed
preview.toCheck      // no trial result for this version yet
preview.unsuitable   // with the exact missing features
await host.setRun({ plugin: "bob/history", run: "quickjs" })
```

- The manifest records environment features found in the built code. The author does
  not write them. A way of running declares what it provides. No mode name is stored
  in a plugin, so a new mode needs no plugin release.
- Analysis is a hint. A probe marked `zod` because of an optional check and missed a
  deliberately hidden access. The trial run decides.
- The switch is an ordinary Live Module Updates operation: new instance, switch, close
  the old one, return on failure. Data lives in the Host and does not move.
- The application may set rules by source or author. It never moves a plugin to a
  weaker mode without the installation owner's decision.

## Work cards

All belong to step 9, which comes later; the port itself is in C2.

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| E1 | QuickJS and frame runs for `kit check` and CI | Offering them as protection | 300-500 |
| E3 | First-day proof: each need denied or absent, incomplete lists, restart between calls | Performance | 150-250 |
| E2 | `environment`, `provides`, `previewRun`, per-plugin switch | Choosing isolation | 200-400 |

## Checks

1. Every fixture passes in process. The portable ones also pass in QuickJS and, for
   components, in a frame; the other two give exact warnings, not errors.
2. A plugin switches there and back while its neighbors and form text remain.
3. A failed start in the new mode leaves the old one working.
4. A plugin with `node:fs` is `unsuitable` with that name.
5. A hung call ends at its deadline where the way of running can stop it. In process
   an endless loop cannot be stopped; the test records that fact.
