---
id: architecture.plugin-platform-overview
type: architecture
status: proposed
owner: architecture
summary: Defines how applications expose extension points and orders the existing Host corrections, planned features and qualification work.
related:
  - ADR-0024
  - ADR-0025
  - ADR-0026
  - ADR-0027
  - ADR-0028
  - ADR-0029
  - OD-003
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

## Feature design rule

Treat an application as an extensible platform from its first feature.
This makes the [live application vision](../../open-decisions/OD-003-module-runtime-and-public-spi-choices.md#owner-prioritized-live-application-platform-vision-2026-11-18)
part of normal feature work. A user or agent should be able to add behavior,
see it take effect, retain choices after restart and reuse the result in a
compatible application. This applies to backend workflows as well as UI.

For every coherent feature, answer these questions in the existing feature
contract or design. A private helper needs no separate document or lifetime.

1. What should another team be able to add, check, change or observe without
   editing this feature? Declare the smallest useful typed place or operation.
   Give a reason when a whole feature must remain fixed.
2. What happens with no contributions, a conflict, missing permission or a
   broken contribution? Use the application's own default as the first
   contribution where one exists. Keep recovery and disable controls reachable.
3. Who owns the data and makes the final business decision? Keep authentication,
   grants, canonical writes and integrity checks with the trusted owner.
   An optional check can tighten policy. Removing it cannot remove an invariant.
4. Which unit can be disabled or replaced, what stays alive and how can the
   user tell the new behavior works? Name the owner of state, subscriptions,
   admitted calls, drafts and cleanup. Declare a bounded restart fallback
   wherever the live profile is still unqualified.
5. Can an independent author discover this point from the contract, add a
   contribution and diagnose a refusal without reading the app's source?
   Require no new shell imports, global registration rows or hand-written
   manifest entries for another contribution to a supported point.

For example, Projects opens tabs and a create-task operation. Its own
Overview uses that tab contract. History adds a tab and opens an entry
menu. A third plugin contributes there. A team can also add a title check
before creation. The product capability still checks authority and writes
the task exactly once. Disabling History removes its menu, leaves Overview
usable and explains the missing dependency. A built-in can share this
contract without becoming an independently published artifact.

See [the worked example and boundary choices](../../research/plugin-platform-readiness-review-2026-12-26.md#designing-applications-around-extension-points).
The review records the problems found. These plans specify the proposed
delivery and the observations needed to claim support.

## Start with the task in front of you

Use one row and its linked plan. Each row names the first decision that
can change the design. The original stage estimates below are background.

| Assignment | First concrete decision | Where to stop |
| --- | --- | --- |
| Expose a feature to other authors | [Choose a call, read, place or event](logic-and-views.md#where-to-put-a-requested-extension). Identify the trusted owner and a useful default | One typed extension and the failure behavior. No generic plugin manager |
| Connect the current Host | [Complete I6](#how-to-close-the-integration-work) and [trace one answer](needs-permissions-and-commands.md#decision-examples-for-i6) through the actual connector | No permissions bypass, secret in evidence or speculative policy language |
| Correct the Kit | [Select the execution profile](execution-and-isolation.md#kit-profiles), [compare archive readers](manifest-package-and-catalog.md#structural-cases-for-both-readers) and [protect the project edit](author-and-agent-tools.md#editing-a-dependency-safely) | No publication, third-party execution claim or new package |
| Preserve user data | [Check adapter guarantees](contract-host-and-data.md#what-the-current-storage-adapter-has-to-change), [walk four records](contract-host-and-data.md#worked-example-for-the-migration-owner) and [resume removal](contract-host-and-data.md#removal-interrupted-cleanup-and-reuse) | No migration for another owner, automatic expiry or implicit destructive fallback |
| Replace running behavior | [Distinguish publication, useful output and cleanup](contract-host-and-data.md#one-update-observed-at-three-boundaries) | One LMU switch. No duplicate start, guessed result or automatic installation |
| Add a client or renderer | [Pick the responsible step](interface-and-places.md#what-each-step-delivers) and [trace a reconnect](interface-and-places.md#follow-one-request-through-a-reconnect) | One shared client, one current source and one owner per mount |
| Deliver the first usable package set | [Choose the fixture](fixtures-and-end-to-end.md#how-to-read-a-fixture-result), then [identify the candidate](releases.md#decisions-on-the-candidate) | Eligibility, publication and product adoption are separate decisions |

### When the implementation differs from the plan

Start with the installed contract, its accepted decision and the current
source. A card's type fragment illustrates intent. When it omits a
required field, preserve the contract and fix the fragment at its owner.
For an existing correction, find the working path and identify what still
fails before changing it. A completed behavior needs a reference to its
evidence, not a second implementation. When the source contradicts an
accepted decision, resolve that discrepancy explicitly before relying on it.

Keep a change small by following one request from its typed input through
the owner to the observable result. Include the costly failure case. For
an update, for example, distinguish a failed preparation from an uncertain
write. A short helper inside the owner can handle both. A new shared
mechanism needs an actual invariant and a named consumer. Preserve the
existing split between Get Modular, LMU, EF and the application described
[below](#owners).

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
| `@extension-foundation/host` | Engine and `host/testing`. Planned client, DOM, DOM testing, React and trial entries. `host/describe` is deferred | Applications |
| `@extension-foundation/kit` | Author commands and library | Plugin authors, as a development dependency |

Keep one author API. Retire legacy exports only with the affected qualification inputs and a migration guide. The release list and public entry points are separate decisions.

## Order of work

### Baseline and next steps

As of [431f549](https://github.com/agent-teams-ai/extension-foundation/tree/431f549ccfa12c2de674e4016b8b3c6aa3b64044)
steps 1–5, the individual step 6 features, D1 and K2a have landed. The
public Host still uses test access. [I6](https://github.com/agent-teams-ai/extension-foundation/pull/161)
must connect the actual permission path. The rows below describe future
work, not completed qualification. Reconcile against the integration head
before assigning a correction. Keep a single evidence link where a newer
change already satisfies it.

| Order | Work and dependency | Observable result |
| --- | --- | --- |
| 1 | I6 after the feature implementations | Authenticated commands, real permission decisions, settings, history and delivery work together. No permissive stand-in remains. |
| 2 | H1 Kit after D1 and K2a. H2 settings, H3 grants and history, H4 delivery and H5 activation after I6 | Correct existing defects at their owners. H1 may proceed independently of the Host integration in Kit. Coordinate shared package rules with Host. |
| 3a | S7 after I6 and D1. D2–D5 after S7. D6 after D1 and D3. I7 joins D2–D5, H2, H4 and H5 with the root lifetime agreed in H3 | Installation, data, exact attempt and recovery agree through restart. D6 supplies author evidence before qualification. |
| 3b | S8 after I6, sharing identity meanings with S7. V1–V4 after S8, then I8a. S9 → W1–W3 → I8b. Y2 contract → Y1 and Y2 → I8c | One client model on three UI hosts. Nested places, windows and spots are in scope. Run the update-dependent cases after I7. |
| 3c | K2b after I6 and K2a, using H1 before accepting probe results. K2c after K2b, I7 and I8b | A packaged trial first without a page, then with a page. No trial approval persists into a real installation. |
| 4 | E1–E4 as their fixture prerequisites arrive. Join all corrections, I7, D6, I8a–I8c, K2b and K2c before E5 eligibility | Persistent recovery, independent applications, honest trust limits, platform matrix and scale figures on the candidate. |
| 5 | E5 packaging → E6 independent authors → E7 release decision | Correct missing platform evidence, resolve material findings and obtain the owner's release decision before merging a version proposal. |
| Later | Step 9 and [deferred work](#deferred-with-a-prepared-seam) | Keep mobile, new execution profiles, data export and declarative migration helpers outside the first release claim. |

### Parallel implementation and local integration

Start with two independent changes. One owner finishes [I6](https://github.com/agent-teams-ai/extension-foundation/pull/161)
on the actual permission path. A second owner takes the Kit process and
archive cases of H1. The first available reviewer takes I6 as soon as
there is a concrete change. Continue with the Kit cases while a change to
the common package reader is being reconciled. Neither a proposed plan
nor a public branch with a known authorization gap is a usable Host base.

**What “after” means for development.** The upstream change has a named
commit, an independent review appropriate to its risk and a locally
observed outcome at the boundary the consumer needs. Use that exact
commit on a local integration branch. A dependent author can proceed
before the upstream PR is merged. Independent authors keep the narrowest
base that contains their inputs. Landing on the default branch, proving
platform support and publishing each have their own conditions.

| When work becomes available | Dispatch immediately | What can wait |
| --- | --- | --- |
| While I6 is open | H1, plus a joint example for S7 and S8. Describe the same installation before and after reinstall, a reviewed change, a lost reply, a new page and a stale source. Prepare inputs for private guides. | Changes consuming the permission path. No temporary authorization or alternative protocol. |
| I6 accepted locally | Give S7 and S8 the agreed example. In parallel dispatch H2–H5 to their feature owners and K2b to the trial owner as capacity allows. | S8 need not wait for all storage work. The K2b owner may develop the adapter while H1 is open. Trust its result only after H1. |
| S7 available | D2 and D4 cover storage and live replacement. D3 also opens D6. D5 can use the agreed source contract. Start I7 on the inputs in row 3a. | D6 does not delay I7. Keep the shared installation conditions in S7 and the only live switch in Live Module Updates. |
| S8 available | Start V1–V4. Supply the V3 surface to V4 first. Join in I8a. Move immediately to S9, then W1–W3 and I8b. | Rendering can proceed without I7. The later of I7 and I8a owns the real update, disconnect and recovery journey. |
| I7 and I8a available | E4 can measure with H5. Run it independently of the UI work on an uncontended machine. | Preliminary timings guide profiling. Keep qualification on the specified machine open. |
| I8b available | Deliver the small Y2 contract first. Split Y1 and the rest of Y2, then join in I8c. In parallel, K2c can proceed with I7 and K2b. | K2c and I8c have no mutual dependency. Neither can be omitted from qualification. |
| I7 and I8c available | Start E2. Start E1 with H2–H4 and E3 with H1 and I6. Prepare private examples and packaging while the fixtures mature. | E1–E3 do not wait for each other or for E4. Apply the [candidate conditions](fixtures-and-end-to-end.md#step-11-dependencies) before changing eligibility. |

**Allocate people to the next dependency.** With two implementers,
finish I6 and H1, then keep one on the storage path and one on the page
path. Fold required corrections into their owning work before each join.
Schedule K2b on the first available turn. With four, keep a third on
Host corrections and a fourth on Kit, then D3 or the current missing
input to I7. With more capacity split the independent D and V work first,
then W and E. Keep a reviewer available for permissions, data and
concurrency. These are scheduling examples. Give the next person the
oldest missing input to a join before starting another downstream branch.

**Avoid repeating integration work.** Each feature owner supplies its
contract and one useful outcome including a failure. One integrator
orders edits to the same composition root, export list, bindings, package
policy and lockfile. Include any new runtime export of core in
`fixtures/pubgrub-wasm-spike/ts/browser.ts` in the same change. Coordinate
the following overlaps before assigning a second writer.

| Shared surface | Who changes what |
| --- | --- |
| Host commands and access | I6 establishes the authenticated route. H3 owns grant lifetime, H5 the selection result, V2 the page-facing operation and I7 the update. Preserve one decision at each owner. |
| Installation state and events | S7 defines the conditions. D2 changes sets, H2 handles secret references and H4 owns delivery completion. Integrate removal once through I7. |
| Kit | H1 owns execution and archive agreement. D6 adds comparison. K2b/c use trial entry points. Coordinate the CLI and the contract generator with one writer. |
| Applications | I6, I7 and I8a each contribute their Notes scenarios. One person assembles the shared setup. Transfer the Workspace fixture from I8b to I8c and then E1. Give E2 and E3 separate entry points. |

Keep the existing I6 change independently reviewable. Group related
follow-ups by observable behavior. Separate permissions and data risks
from unrelated presentation work. A card is a unit of assignment, so a
few related cards can share one delivery. Avoid a long stack of tiny PRs.
Keep independent changes on a common accepted base where possible.
Review a dependent change relative to its actual parent. If the parent
lands by squash, compare the resulting content with the original input
and submit only the outstanding delta against the new base.

For example, if the storage agreement changes while V3 renders the
page, the S7 owner identifies the changed outcome and updates the shared
example with S8. Revisit the affected I7 and V1 mapping. Keep unrelated
rendering and Kit work moving. If an authorization decision is uncertain,
stop consumption of that decision. Never fill the gap with a permissive
provider. Follow [local feedback and final CI](fixtures-and-end-to-end.md#local-feedback-and-final-ci)
for the handoff, integrated local runs and the final platform pass.

### Corrections to the existing implementation

The [review](../../research/plugin-platform-readiness-review-2026-12-26.md#changes-to-the-existing-implementation)
uses C1–C11 for observations. The H labels below identify follow-up work,
distinct from the older C labels in the contract design.

| Work | Locations and decision | Acceptance before relying on it |
| --- | --- | --- |
| H1, C1–C3, C6, C10 | [Kit execution](author-and-agent-tools.md#authoring-trust-boundary) and [package rules](manifest-package-and-catalog.md#one-structural-decision) | No ambient credentials or invalid child evidence. Both readers agree. Two contract IDs cannot overwrite one another. |
| H2, C4–C5 | [Settings and recovery](needs-permissions-and-commands.md#saving-settings) | One owner per save. Lost replies and restart leave a usable binding and discoverable cleanup. |
| H3, C7–C8 | [Grants and history](needs-permissions-and-commands.md#activity-lifetime-and-history-pages) | A second active root cannot erase the first grant. A page of decisions cannot hide earlier activities. |
| H4, C11 | [Delivery and shutdown](contract-host-and-data.md#delivery-and-shutdown) | A late read or save does not duplicate work, overwrite a successor or imply successful close. |
| H5, C9 | [Activation](contract-host-and-data.md#one-activation-plan) | One ordered selection on the successful start path and consistent action and access facts. |

### How to close the integration work

1. **I6 connects the real boundary.** In the permission command decode
   only the supported scope fields. Construct the trusted actor from the
   authenticated request. The question owner claims the shown revision.
   The grant owner persists only an eligible audience. Never let a page
   change the actor by echoing a larger object. Reject a stale or
   incomplete answer before any effect. Clear pending questions before
   grants when retiring an installation.
2. **Exercise the protected path.** Run a positive operation and then a
   refused one through the installed fixture. Observe the precise refusal
   and the absence of any protected write, request, secret delivery or
   grant. Include a changed wrapper input, undeclared object, missing
   limit, read-only replacement and a call retained after close. A plugin
   throwing an unrelated error cannot satisfy this scenario.
3. **Carry existing obligations forward.** Verify object removal and
   rename across every retained set. A changed owner mapping cannot
   inherit old values. Preserve retry when loading a stored event fails.
   Keep emergency revoke and disable available during an audit outage.
   Exercise the existing record key encoders with the same valid and
   invalid examples. Keep domain ownership local until a shared meaning
   is established. Inspect actual integration changes before assigning
   a duplicate repair.
4. **Give failures a useful owner.** The integration owner resolves
   shared signatures, bindings and package policy. A feature owner fixes
   its own decision. A new core runtime export must also reach the
   browser inventory in `fixtures/pubgrub-wasm-spike/ts/browser.ts`.
   Record unresolved platform coverage next to its intended qualification
   scenario. A local success does not establish support on another OS.

### When another application can rely on this

| Decision | Minimum evidence | What remains outside that claim |
| --- | --- | --- |
| Author a new contribution | A fresh author discovers an empty point, adds a useful contribution and corrects one refusal from public materials | Trust in arbitrary code |
| Reuse a feature | A second fixture application supplies its own policy, adapters and appearance with the same contract and plugin archive | Support for every product or a stable cross-consumer runtime |
| Enable live replacement | A persistent adapter proves conditional publication, recovery after response loss, useful new output and release of old work | Another backend or concurrent independent writers |
| Depend on scale | [E4 measurements](fixtures-and-end-to-end.md#measurements-for-e4) include actual active counts and recovery after repeated changes | A larger active population than the one measured |
| Adopt in a product | Complete the fixture decision first. Review that application's pins, storage, authority and rollback path separately | Automatic adoption of later versions or new execution profiles |

The [score targets](../../research/plugin-platform-readiness-review-2026-12-26.md#evidence-that-would-move-each-score-to-nine)
translate each weakness into observable evidence. Keep the least capable
supported profile explicit. A missing safety guarantee blocks the affected
profile even if unrelated scores improve. Repeated success across independent
applications and upgrades is stronger evidence than a single demonstration.

Earlier estimates describe the original decomposition. In particular the
old 7,400–11,900 second-stage estimate predates the detailed cards. The
eight step 7 cards alone estimated 4,150–6,850 lines with tests. The three
8c cards estimated 1,100–1,850. H1–H5 and the recovery changes require
separate estimates. Use feature outcomes to split delivery. Keep estimates
with the detailed work breakdown instead of summing overlapping tables.

### Main stage in parallel

This is the original breakdown of the baseline, kept for ownership and
estimates. Use [the current order](#baseline-and-next-steps) for new work.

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

Until step 6 the Host accepts only fixture plugins and requires an explicit test permission port.
The link of an inner call to the object of the outer one (`on`) is checked from step 4; limits (`only`)
are refused until step 6.
The decision point stands before each call from the start, so step 6 does not change plugins.

### Work in other repositories

| Item | Owner | Needed by |
| --- | --- | --- |
| X1, LMU | Live Module Updates | B2 already consumes the workspace pin. Use its authority contract in D4. |
| X2, Effect integration | Get Modular | B2 already uses the adapter. Preserve the independently owned version pin. |
| X3, module test support | Get Modular | Use the released test entry when admitted by the consumer pin. Do not duplicate it. |

Read the [authority and recovery requirements](contract-host-and-data.md#conditional-publication-and-recovery)
before selecting a storage profile. No second switch belongs in the application.

## Rules for every step

- Group related corrections by one observable outcome. A contract change includes its direct consumers and rejecting cases.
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
| `kit discover`, `preview`, `update`, `explain`, `showSpots` | Use existing relation facts and preview results where available | Authors outside our projects |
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
