---
id: architecture.plugin-platform-overview
type: architecture
status: proposed
owner: architecture
summary: Entry point for the plugin platform plans, with the outcome, owners, vocabulary, pull request order, size and deferred scope.
related:
  - ADR-0024
  - ADR-0025
  - ADR-0026
  - ADR-0027
  - ADR-0028
  - ADR-0029
  - OD-004
---

# Plugin Platform

<!-- cspell:words Mikro -->

## Outcome

Any application, not only an Agent Teams product, can open places in its
interface and logic to plugins. A plugin can extend the application, another
plugin, and a plugin that extends a plugin. A person or a coding agent can write
one plugin file, check it, try it and use it. The application keeps control of
permissions, data and appearance.

These documents are plans. They authorize no production Host and claim no
finished code. Real applications are connected only after the whole platform
passes on fixtures ([ADR-0028](../../decisions/0028-qualify-the-plugin-platform-on-fixtures-before-applications.md)).

## Plans

| Plan | Owns |
| --- | --- |
| [Contract, Host and data](contract-host-and-data.md) | Author syntax, six actions, Host engine, relation graph, plugin data, updates |
| [Manifest, package and catalog](manifest-package-and-catalog.md) | What a plugin package contains, contract packages, compatibility, limits |
| [Needs, permissions and commands](needs-permissions-and-commands.md) | What a plugin declares, how the application decides, questions to the user |
| [Logic and views](logic-and-views.md) | Logic written once, connectors, choice of view, use without the plugin system |
| [Interface and places](interface-and-places.md) | Headless state, standard components implemented by each application, own layout, any UI library |
| [Execution and isolation](execution-and-isolation.md) | How code runs now, how the way of running changes later |
| [Releases](releases.md) | Versions and publication of the platform packages |
| [Author and agent tools](author-and-agent-tools.md) | `kit` commands and their answers |
| [Fixtures and end-to-end checks](fixtures-and-end-to-end.md) | Test applications, plugins, scenarios and exit criteria |

## Vocabulary

| Word | Meaning |
| --- | --- |
| Application | The program that accepts plugins |
| Host | The platform engine inside the application |
| Place | A typed point where plugins may add something, for example project tabs |
| Contribution | One thing a plugin puts into a place |
| Capability | One named operation a plugin may call, for example `projects.read` |
| Need | A capability that a plugin declares |
| Grant | The application's record that a plugin may use a capability on some object |
| Connector | Code that answers a plugin's request with the means of one application |
| Way of running | Code that starts a plugin: in process today, isolated later |

## Owners

| Concern | Owner |
| --- | --- |
| Composition of Host modules, slots, scopes and observed state | Get Modular |
| Replacing a running generation, rollback of the switch | Live Module Updates |
| Selecting exact versions | `artifact-planner` in this repository |
| Contract, manifest, Host engine, permissions, relation graph, `kit` | This repository |
| Checks of installed npm packages, used in this repository's CI | Engineering Foundation |
| Places, capabilities, storage, users, roles, appearance | The application |

| Part | Get Modular | Effect |
| --- | --- | --- |
| Host engine on a server, desktop or in a browser | yes | yes, through the Get Modular adapter |
| `host/client`, `host/dom`, `host/react` | yes | no, to keep the browser part small |
| `kit` | no, static imports | yes: temporary folders, cancellation, coded errors |
| `core`, plugin code, contract packages | no | no |
| Fixture applications | yes, except "Existing site", which proves use without it | their choice |

Effect types never appear in a public signature; CI checks this.

## Packages

| Package | Contents | Who installs it |
| --- | --- | --- |
| `@extension-foundation/core` | `definePlugin`, `definePoint`, `defineOperation`, `defineCapability`, `defineNeeds`, `defineState`, `defineSettings`, manifest schema; `core/run` runs logic without a Host; `core/ui` standard components, `core/ui/react` for views in React | Plugin authors, applications |
| `@extension-foundation/host` | Engine at the root; `host/client`, `host/dom`, `host/react`, `host/describe`, `host/testing` | Applications |
| `@extension-foundation/kit` | Author commands and library | Plugin authors, as a development dependency |

The five existing packages stay. `core` changes in place: no second API remains.

## Order of work

The owner put the main stage first: a plugin, a plugin on top of it and a third one on top of
that, running in one application. Everything else follows it. Numbers of steps are names used in
the other plans; inside a stage the work is parallel.

| Stage | Steps | Result | Lines with tests |
| --- | --- | --- | ---: |
| Documents | 0 | Paper fit of the contract to three waiting applications; done | - |
| Main | 1-5 | A chain of three plugins works in "Notes" without an interface and without permissions | 6,800-11,550 |
| Second | 6, 7, 8a, 8b, 8c, 10, 11 | Permissions, updates, interface, tools for authors, first public `0.x` release | 5,800-9,900 |
| Later | 9 and the [deferred parts](#deferred-with-a-prepared-seam) | Added when their reason appears | 1,900-3,750 |

Fixture applications, plugins and end-to-end checks are about 4,300-7,200 lines more, of which the
main stage needs 1,000-1,700. All numbers are estimates, not quotas. Roughly 60 percent of the main
stage is implementation, about 4,100-6,900 lines, and 40 percent tests, about 2,700-4,650.

| Step | Result | Needs | Lines |
| --- | --- | --- | ---: |
| 1 | New packages without evidence files (R0); current Engineering Foundation and the simpler release flow (R1) | ADR-0027 accepted | 550-1,100 |
| 2 | Contract, manifest, planner input, types of `core/ui` and of views | R0; ADR-0024, ADR-0025, ADR-0026, ADR-0028 and ADR-0029 accepted | 2,350-3,950 |
| 3 | `kit create`, static `kit check`, packing, sources, contract package, two files of a view, shared styles | 2 | 1,300-2,200 |
| 4 | Host skeleton: install, call, state, disable, remove, restart | Skeleton of 2, X1, X2 | 1,500-2,400 |
| 5 | Six actions at run time and the relation graph | Skeleton of 2 | 1,100-1,900 |
| 6 | Permissions, pending questions, simple history | Main stage | 2,200-3,700 |
| 7 | Data migration, updates, rollback | 6 | 750-1,250 |
| 8a | `host/client`, `host/react`: questions, permissions, history, 7 places, built-in views | Main stage; its questions need 6 | 850-1,500 |
| 8b | `host/dom`, 13 standard components at run time, installed views in React, Vue and without an implementation | Main stage, U1, U2 | 1,300-2,250 |
| 8c | Spots, windows, nested places | 8b | 300-500 |
| 10 | `kit describe`, `try`, `use` | Main stage | 400-700 |
| 11 | Full end-to-end run on four fixtures, first public release | All above | in fixtures |

In the second stage three lines run side by side: permissions and updates (6, 7), interface
(8b, 8a, 8c) and tools (10). They meet in step 11.

### Main stage in parallel

One small pull request, S0, fixes what the parts say to each other. After it nobody waits for
somebody else's code: each piece works against the types of S0 and against the three manifests
written by hand there.

| Piece | Result | Owns these files | Starts after | Lines |
| --- | --- | --- | --- | ---: |
| R0 | A new package needs an accepted decision and a catalog line, no evidence files. Features live in the catalog. Packages of the platform are checked by the shared tools instead of the local rules for a scaffolded library. Releases are paused until R1 | `architecture/`, `tests/`, `.github/workflows/`, `packages/README.md` | ADR-0027 | 350-700 |
| S0 | All public types, manifest schema, error codes, three plugins of the chain with manifests written by hand; `host` with a contract descriptor for every port between its modules, the profiles of both module standards, lint and their checks | `packages/core/src/features/contract`, `packages/core/src/features/manifest`, `packages/host`, `architecture/` | R0, ADRs of step 2 in `main` | 700-1,050 |
| A1 | `plugin.ts` gives the same manifest as the one written by hand; wrong examples do not compile | `core`: `contract`, `describe` | S0 | 450-850 |
| A2 | Reading and limits of manifests, planner and catalog on them, old contribution API removed | `core`: `manifest`, `contributions`; `artifact-planner`, `catalog`, `node-artifact`, `node-catalog` | S0 | 950-1,650 |
| A3 | Package of parts and its digest; reading and checking a package, file and npm sources; contract package | `core`: `package`; `host`: `packages`; `kit`: the package itself, `packing` | A1, reading of A2 | 450-750 |
| A4 | `create` and static `check` | `kit`: `authoring` | A3, U2 | 500-850 |
| B1 | Installation record, area in every key, plugin state, storage port with checks and a version in memory | `host`: `installations` | S0 | 450-700 |
| B2 | An instance of a plugin in its own scope, held by Live Module Updates: start, stop, schedule, restart | `host`: `plugin-instance`, `running` | S0, B3 `core/run`, X1, X2 | 400-650 |
| B3 | `core/run`, calls with deadline and cancellation, long calls | `core`: `run`; `host`: `calls` | S0 | 400-650 |
| B4 | Six actions, conflicts, user order, events in memory | `host`: `actions` | S0 | 800-1,400 |
| B5 | `RelationGraph` and its questions | `host`: `relation-graph` | S0 | 300-500 |
| F1 | "Notes" with SQLite, the chain of three plugins, scenarios of the main stage | `fixtures/notes`, `fixtures/plugins` | now without plugins; records after B1, plugins after A1 and A3 | 1,000-1,700 |
| R1 | Step 1 | `.github/`, release scripts, root `package.json` | R0, S0 | 200-400 |
| U1 | Types of `core/ui` and `core/ui/react` | `core`: `ui`, `ui-react` | S0 | 250-400 |
| U2 | Two files of a view from one source, styles | `kit`: `views` | A3, U1 | 350-600 |
| I1 | Composition root, module `commands` that runs install, enable, disable and remove across the other modules, public `host` API, scenarios pass from installed archives | `host`: `src/composition`, `commands` | A1, A2, A3, B1-B5, F1 | 250-400 |

- Critical path: ADRs, R0, S0, `core/run` of B3, B2, I1. X1 and X2 are in other
  repositories and therefore start first, together with the application of F1.
- R1, A4, U1 and U2 belong to the main stage but do not hold back I1.
- A piece edits only its own files. After S0 the types in `contract` are changed by A1 alone, on
  request of the piece that found a mistake. R0, S0 and R1 change the common files: `architecture/`,
  workflows, the lockfile and `pnpm-workspace.yaml`. Any other piece adds there only the lines of its
  own feature and the dependencies it needs. One integrator decides the order of merging. S0 adds
  TypeBox, Effect and Get Modular.
- B1-B5 do not import each other. They know only the contract descriptors of S0. Each is tested with
  the versions of its neighbors in memory.
- Each of B1-B5 delivers its own declaration, module, group, module test and part of the expected
  bindings, as [Host modules](contract-host-and-data.md#host-modules) describes. I1 only lists the groups.
- Pieces are merged as soon as they are ready. `host` and `kit` are not in the release list, and
  `core` is not released between S0 and A2, while the old API still exists.
- One review for each piece and one more after corrections. Findings after merge are corrected forward.

| Piece | Done when |
| --- | --- |
| R0 | A test package with an accepted decision and a catalog line passes; without one of them, with a wrong `private`, or with a feature missing in the catalog it is refused |
| S0 | The chain compiles, every forbidden example fails, and `pnpm check` passes. The new checks reject a wrong namespace, a module file in the wrong folder, an undeclared composition contract, an import of `@get-modular/*` outside `composition/` and a changed pin of a standard |
| A1 | [Acceptance of step 2](contract-host-and-data.md#acceptance-of-step-2) except point 8 |
| A2 | The planner selects the chain, names the missing middle plugin, refuses unknown keys and oversized manifests; no import of the old API remains |
| A3 | The same source packed twice gives one digest; a changed file is refused; an outside project compiles against the contract package |
| A4 | A plugin made by `create` passes `check`; each error names file, reason and one correction |
| B1 | Two writers with one revision: the second is refused. Two areas never see each other. The checks pass in memory; F1 runs the same checks on SQLite |
| B2 | After disable, remove, crash and restart no scope or resource remains open, and only the plugin concerned stops. Closing during start, two closings at once and a failing cleanup are tested with barriers, without waiting by time |
| B3 | The same logic runs with and without the Host; an expired call is cancelled; a long call reports progress |
| B4 | Three orders of installation give one result; a conflict keeps the original; a refusal passes through a wrapper unchanged; two plugins that answer each other's events stop with `cascade-limit` |
| B5 | Answers for the chain and for 1,000 generated plugins on the Effect version of X2; a cycle of required dependencies is named |
| F1 | The application works without plugins, and the scenarios are written against the types of S0 |
| R1 | [Checks of releases](releases.md) |
| U1 | Point 8 of the acceptance |
| U2 | Both files load; styles do not leave the view |
| I1 | The main stage is done, see below. `checkWiring` compares the bindings with the hand-written list; construction fails and is interrupted at every module without anything left open |

The main stage is done when "Notes" installs three packed plugins of different authors,
the third uses all six actions on the first two, state survives a restart, disabling the middle
plugin turns off exactly what depends on it and enabling it restores everything, and all
scopes are closed at the end.

Until step 6 the Host accepted only fixture plugins. Since step 6 it takes the application's own
rules as its permission port and has no mode that allows everything. The link of an inner call to the
object of the outer one (`on`) is checked from step 4, limits (`only`) from step 6.
The decision point stands before each call from the start, so step 6 does not change plugins.

### Work in other repositories

| Item | Owner | Needed by |
| --- | --- | --- |
| X1: release of Live Module Updates 0.5.1. The wider Node range is merged and waits for publication; the published 0.5.0 accepts only Node 24.22.3 and 26.12.1 | Live Module Updates | B2 |
| X2: `@get-modular/effect` 0.3.0 retains Effect 4.2.2 and supplies the native TEST adapter | Get Modular | B2 |
| X3: native `smoke` and `isolate` from `@get-modular/effect/testing` 0.3.0 are enforced by `qualification:host-native:check` for TEST fixtures | Get Modular | I1 |

Native module tests use the public `isolate` kit with explicit borrowed inputs;
root tests pass the supplied assembly to the actual root and verify failure,
defect and interruption. Existing Host ownership and retirement controls remain.
The retired X3 exception is absent from the TEST profile and rejecting gates.
No own copy of the kit or second lifetime owner is introduced.

Until X1 and X2 are published, B2 is written against archives packed from their merged commits. It is
merged only with the published versions. The integrator of the main stage owns this and removes the
archives. No own switch of generations is written.

No new storage is requested from Live Module Updates; see
[who stores state](contract-host-and-data.md#who-stores-state).

## Rules for every step

- One pull request, one result that a user or author can see, or one piece of the main stage.
- Unit tests only for permission decisions, data migration, update recovery and
  non-trivial algorithms. Everything else is proved by the end-to-end scenarios.
- Installed archives, not neighboring source folders, are used in fixtures.
- An exception written into the platform for one fixture is a contract defect.
- No code or type names with `v1`, `v2`. A breaking change edits the contract,
  all fixtures and the migration guide together.
- Check the consumer profile and the Get Modular standard pin before adding a
  module boundary, as [AGENTS.md](../../../AGENTS.md) requires.
- Every finite external command in `kit`, fixtures and release scripts runs through
  [node-or-bun](https://github.com/agent-teams-ai/node-or-bun) or a runner built on it. The adapter is
  chosen once at the entry point, never detected. The `kit` command line runs on Node; Bun is claimed
  after a check. A long process with input, needed by an isolated way of running, is a recorded exception.
- A new dependency is the latest stable version on the day of the change, exact in the catalog. One
  exception: all MikroORM packages have the version that Live Module Updates names, now 7.2.14.
- PostgreSQL and SQLite in fixtures are used through MikroORM, without SQL strings. Its declarations fail
  the strict check of libraries, so the fixture carries a small recorded patch, removed when MikroORM
  is corrected. `skipLibCheck` is not used.
- `core`, `host` and `kit` follow the organization's
  [Universal SDK Standard](https://github.com/agent-teams-ai/.github/blob/main/docs/universal-sdk-standard.md).
  Their adoption record is in `packages/README.md`; S0 creates it and each new entry point adds its line.

## Deferred, with a prepared seam

| Later | Seam that exists from the start | Return when |
| --- | --- | --- |
| Trial ways of running, first-day proof, `previewRun` (step 9) | One start port, copied data | Before the first plugin of an unknown author |
| Isolated execution | One start port, copied data, `environment` in the manifest | [OD-004](../../open-decisions/OD-004-isolated-execution-of-plugins.md) |
| Views on a phone and `host/describe` | Views from standard components contain no HTML | An application with a phone client, after [OD-005](../../open-decisions/OD-005-installed-plugins-on-a-phone.md) |
| Frame for a view | `styles: "frame"` is in the types; the Host answers "not supported yet" | A view that breaks in `shared` and `own` |
| `kit discover`, `preview`, `update`, `explain`, `showSpots` | The Host already answers `explain` and previews | Authors outside our projects |
| Source checks and blocking of bad versions | Digest and source in each installation record | Before the first plugin of an unknown author |
| Extended history: path of data, encrypted IDs, names by the viewer | Activity ID, its parent and revisions in each line | An application with several people in one area, or plugins of unknown authors |
| Teams, roles, administrator rules | Installation area and one "may this person do it here" port | First application with teams |
| Catalog service and its headless client | Source port, one record per plugin, stable names | Plugins from unknown authors |
| Company policy language | One decision function | Rules that grants cannot express |
| Other author languages | JSON messages and JSON Schema in the manifest | First plugin that is not TypeScript |

Not planned: numeric priorities, several versions of one plugin in one
application, a shared UI store, a mandatory network protocol inside one process.

## Open checks

These are facts to measure inside the named step, not decisions for the owner.

| Check | Step |
| --- | --- |
| `effect/Graph` in a real browser and after the next Effect minor release | 5 |
| Engine size in a browser with the updated Effect adapter | 4 |
| `host/client` and a described view in React Native on a device, iOS and Android | Later |
| What can be reused from the TEST kit `review-authoring-kit-v1` | 3 |
