---
id: architecture.plugin-platform-fixtures-and-end-to-end
type: architecture
status: proposed
owner: architecture
summary: Four fixture applications, a set of plugins and end-to-end scenarios that qualify the platform before any real application.
related:
  - ADR-0028
---

# Plugin Platform Fixtures And End-To-End Checks

<!-- cspell:words Tamagui Mikro -->

## Purpose

Prove the whole user journey under controlled conditions. Real applications wait
until this passes.

## Before the contract is fixed

Step 0 places three waiting applications on paper: a desktop application with its own
React interface, a web service with roles, and an integration whose interface is a chat
platform. For each: screens, menus, data, roles and
background work are mapped to places and capabilities. Anything that does not fit
changes the contract. No code is written, and product details stay in their
repositories.

### Result

Checked on 2026-12-25 by reading code, nothing was run. Of 67 screens, objects, actions, roles and tasks
32 fit, 29 fit partly and 6 did not. The gaps led to these decisions:

| Gap | Decision | Step |
| --- | --- | --- |
| Object ID unique only inside another object, several levels of containers | ID from several fields; containers from a port | 2, 6 |
| Changes that are not calls: files, messages from outside, background results | `defineEvent`, `observe` | 2, 5, 6 |
| Shared plugin data visible to people without access | `for` and `object` in `defineState` | 2, 6 |
| Shared and personal secrets, their storage | `for` in settings; secrets port | 2, 6 |
| Notifications from background work | `notify` | 2, 8a |
| Commands with input, conflicts of keys, buttons that outlive a view | An operation as data in commands and `action` | 2, 8a, 8b |
| Work longer than 10 seconds | `long: true` | 2, 4 |
| Many workspaces or chat servers in one application | Area in every key | 4 |
| Several processes | One Host process, others call it | 4, 8a |
| Agents, bots and services act | Three kinds of subject | 6 |
| Removed, renamed and reused objects | Reports of the application to the Host | 6 |
| Rights for long lists, repeated sending | Rights port for a list; `origin.activity` | 6 |
| Time of day for background work, settings for each object | Later; new optional fields, no plugin edit | - |
| Messages for many readers in a chat, limits of a chat platform, live streams, sign-in at other services | Later, with the first application that needs them | - |
| Data after it left the Host, consent of people in recordings | Stated limits; the capability owner is responsible | - |
| Personal IDs in grants and state | No change: the same protection as the application's own data | - |

## Applications

Each is small, separate and uses installed archives only.

| Application | Built with | Proves |
| --- | --- | --- |
| Workspace | Web and desktop, server, PostgreSQL, React and Tamagui, two organizations. Phone later | The main journey; its own features are plugins |
| Notes | Until step 8a a program without a window, then desktop; no server; SQLite through MikroORM; one user | No server, login or network is needed. It is not a pattern for products, where the organization uses PostgreSQL |
| Worker | Server and background work, no interface | The platform does not bring an interface with it |
| Existing site | Vue with another component library, own menus | Plugins can be added to a finished application |

E1 uses two areas, an application-owned membership check and one manager
role in the fixture. Notes uses one owner. Neither defines a product role
model. A second writer attempting to use the same Host storage must fail.

## Plugins

1. Built-in with a page, a command and settings.
2. A chain of three authors: a plugin on a plugin on a plugin, with own components on all
   three levels and all six actions.
3. With data that changes shape in an update.
4. With an optional capability, an address limit and a secret, sending to a test
   service.
5. With background work.
6. Universal: one logic for all four applications and for an ordinary program without the
   Host; one source of a view from standard components for React, Vue, no
   implementation and, later, the phone. One connector is written as a separate plugin by another author.
7. With `change`, `check`, `wrap` and `replace`.
8. Own components and standard controls in the supported page adapters. A frame-only view selects a supported fallback or reports unsupported until step 9.
9. Hostile: hangs, uses memory, reaches for the network, local addresses, files outside its
   folder, other data, consent windows and the page; wraps a foreign operation to change
   its object or to carry data out; claims a foreign old name.
10. Written by an independent agent from public materials.
11. A generated set of 1,000, of which 200 are connected.

## Scenarios

| Scenario | From step |
| --- | --- |
| Install, use, update, return, disable, remove; neighbors and entered text remain | 4, 7 |
| Consent, refusal and revocation, also during work and after a restart | 6 |
| The frozen manifest against a changing application | 6 |
| Chain with a missing, broken and conflicting middle | 5 |
| Failure at every update step and a killed application | 7 |
| Same view in Tamagui, Vue and without components | 8 |
| Same view on a phone, built in and described | later |
| One view with its own layout in three web applications; a missing special component and the next view | 8 |
| Replacement of a marked element and return of the original | 8 |
| Universal logic in an ordinary program without the Host | 8 |
| Simple history with a failing store and a killed application | 6 |
| Extended history with two people and the path of data | later |
| Keyboard, narrow screen, ten plugins in one place | 8 |
| Another way of running and back | later |
| No network, old client with a new server | 11 |
| Hostile plugin; every working bypass is recorded | 11 |

### Step 11 dependencies

| Work | Start after | Record before completion |
| --- | --- | --- |
| E1 Workspace | I7, I8c and H2–H4 | Both organizations, membership changes, duplicate writer refusal, late commit, crash and restart on persistent storage |
| E2 Worker and existing site | I7 and I8c | Same supported artifact in a headless app and an existing UI, offline and reconnect cases, no private imports |
| E3 Hostile fixture | I7, I8c, H1 and the integrated permission path | Protected Host operations refuse invalid requests. Record known in-process and page limits separately from enforcement. |
| E4 Scale | I7, I8a and H5 | Population and active counts, budget evidence, ownership after repeated change and cleanup |
| E5 Candidate | Private preparation can overlap E1–E4. Eligibility waits for all four, H1–H5, D6, I8a–I8c and step 10 | Packed identity, migration guide, API surface, working examples and supported platform matrix |
| E6 Independent authors | The exact E5 archives | The six tasks below, including corrections and reasons. No publication needed to start. |
| E7 Release decision | E1–E6 and final review | Evidence for the candidate, remaining limits, authorization and [release conditions](releases.md#first-host-and-kit-release) |

A changed archive invalidates results that consume those bytes. Reconcile
unaffected results by identity. Keep incomplete and skipped runs visible.
Differentiate the step 11 E labels from the deferred execution work.

### Local feedback and final CI

Use this schedule during implementation. The plan records no new test
results. During feature work, make decisions from local evidence and
review. Leave automated workflows configured and running normally.
Defer inspecting, waiting on, retrying and repairing remote jobs to the
final integration phase. Until then use the [parallel work order](README.md#parallel-implementation-and-local-integration).
Record an unavailable platform as pending, even when every local run
succeeds.

#### What to run locally

Use the pinned runtime and package manager from the working revision.
Consult [the repository workflow](../../../AGENTS.md#engineering-workflow)
and the [root scripts](../../../package.json) again if the base changes.
Qualify the toolchain with `pnpm tooling:qualified:check` before using
installed Foundation commands. Prepare a separate worktree and installation
for each active writer. Reuse them across edits while dependency inputs
match. Keep build outputs, fixture data, ports and temporary files separate.

| Moment | Owner and minimum useful work | Reuse and escalation |
| --- | --- | --- |
| Editing one outcome | The author exercises the smallest affected test or fixture with a useful control and a failure. Use `pnpm check:changed` while editing. | Rebuild changed dependencies before testing built imports. A failure in a prerequisite is a reason to repair it or isolate the affected work. |
| Handing over a coherent change | Run `pnpm check:fast` on the submitted tree. Send the exact change for review as soon as it is readable. Attach local results when available. | This already runs Foundation, type checks, the fast architecture gate including lint, package checks including the tests of core, Host and Kit, and the packed core check. Do not append the same commands mechanically. |
| Integrating | One integrator takes reviewed changes in dependency order. Exercise the actual join. Cover the full `pnpm architecture:check` on the integration result and repeat affected checks for changed inputs. | The fast architecture mode alone does not cover full package policy. When `pnpm check` is due it includes the full architecture gate. Lint is already part of both architecture modes. |
| Complete local run | Run `pnpm check` on the combined tree every three or four accepted changes, earlier for changes to public core exports, fixtures or package policy, and on the final candidate. Apply any stricter repository requirement immediately. | Include full qualification. One current complete result can cover several triggers on the same tree. Reuse only matching inputs. A protocol, archive, runtime or adapter change reopens the affected evidence. |

For a focused package run use `pnpm --filter @extension-foundation/host test`
or its core or Kit counterpart. The root package checks and the installed
application answer different questions. For example, a Host authorization
case in I6 needs the actual installed Notes path. The current
[Notes job](../../../.github/workflows/plugin-qualification.yml) provides
these local steps from the repository root after the pinned installation.

```sh
pnpm --filter "@ef-qualification/notes^..." --filter "@extension-foundation/kit..." build
pnpm --filter ./fixtures/notes exec tsc --project tsconfig.json --noEmit --pretty false
node --test --test-concurrency=1 "fixtures/notes/e2e/*.test.ts"
```

While editing, select the affected file that actually exists in the
worktree. Use the complete installed journey at integration. Preserve
a positive operation and the denied effect count. For I7 also interrupt
the reply and recover the original operation after restart. For I8a–c
use installed views where applicable, a stale page action, focus and
draft preservation through replacement. Keep browser and desktop results
scoped to the actual engines and systems used.

#### Keeping local work moving

- Have one integrator schedule heavy jobs. Package checks clean and build
  outputs. Do not run two writers against the same checkout or measure
  E4 while other workloads compete for its machine. Start with one heavy
  run per constrained machine. Add concurrency only where memory, disk
  and independent outputs permit it.
- During a long run review the next change, prepare a failure case or work
  on an independent feature. Record the tested revision, inputs, command,
  terminal result and remaining gap in the existing handoff. An interrupted
  job with no exit result stays unknown. Look for the original process
  before starting a replacement.
- If the combined tree fails, keep its last working predecessor available.
  Identify the smallest conflicting change. Repair it with the responsible
  owner and repeat the affected journey and required gate. Continue work
  based on unaffected inputs. A component result cannot prove that two
  changes work together.

#### When to open CI

1. **Finish local functionality.** Assemble the corrections, data and UI
   integrations, author tools and E1–E4 scenarios. Close local defects,
   reconcile the outstanding reviews and complete the integrated local
   gate. Prepare private E5 materials in parallel. Record remaining
   platform and reference-machine evidence explicitly. This starts the
   final phase even if a required observation is only available in CI.
2. **Identify the target.** Reconcile the actual PR head, base, merge
   group when used and resulting default-branch commit separately. Inspect
   the applicable rules and workflow selectors at each required target.
   Use results already produced for the right inputs. A green summary on
   another commit or an earlier draft does not cover the submitted tree.
3. **Divide failures by cause.** One owner handles common build failures,
   a second handles platform-specific differences and a third handles
   installed applications when independent. Look first at the earliest
   failing prerequisite. Reproduce locally where feasible. Correct the
   responsible source or environment, then consolidate related fixes.
   Retry a specific job on unchanged inputs only for a transient failure.
4. **Account for the actual coverage.** Include applicable CI, package
   conformance, documentation, identity and selected plugin jobs. Check
   platform, runtime, browser, desktop and installed-package coverage
   against the promised scenarios. A pull request may select a smaller
   Notes matrix than a merge group or the default branch. A WebKit job
   covering another fixture cannot establish this one's behavior. Supply
   missing required evidence explicitly. Keep intentional exclusions,
   cancellations and unavailable runs distinguishable.
5. **Qualify and release separately.** Once the E1–E4 and integration
   conditions are met, finish E5 and E6 on the exact candidate. Carry
   results forward only where inputs still match. Resolve required checks
   before each protected merge. Reconcile any resulting commit and
   archives through [the release process](releases.md#first-host-and-kit-release).
   Leave unsupported profiles and unresolved blockers visible at E7.

The final phase can require several revisions. A failed Windows scenario
may lead to a new archive. Repeat the affected local, platform and author
evidence on that archive. Never defer a *known local* permission, data or
integration defect until CI.

### Critical journeys

1. Add a tab and a nested menu contribution to an existing feature using
   only its contract. Introduce a business rule through a permitted check.
   Disable the middle plugin. Its dependants report the cause, the original
   remains useful, and trusted product validation still runs.
2. Confirm one question, change its revision, replay the obsolete approval,
   revoke during a watch and attempt access in another area. No new grant,
   hidden payload, late frame or authorization leak.
3. Rotate a token, lose the reply and restart. Confirm the active binding,
   removal of the retired value and a separate refusal for a mixed-owner
   save. Do not expose actual tokens in retained evidence.
4. Hold an old call across a compatible change. Separately exercise a
   migration requiring drain, a failed preparation, a lost first response,
   a late commit after the caller deadline and cleanup debt. Record the
   original receipt, useful new output and the old owner's final outcome.
5. Reject stale rollback, preserve untouched records, refuse ambiguous
   projection, remove and later reintroduce a state name, and reinstall
   with the same bytes. Exercise indefinite retention and explicit expiry
   racing reuse. No old grants, secrets or deleted objects return.
6. Replace one view with a draft open, delay its mount and file transfer,
   cancel a subscription and reconnect as another subject. Preserve
   unaffected focus, reject stale work and keep a trusted management page.

### How to read a fixture result

Use the smallest useful positive control before the failure case. Keep
the cause visible. If the example never loaded, a failed operation cannot
demonstrate an effective permission policy.

| Journey | Control | Disruption | Evidence of the intended outcome |
| --- | --- | --- | --- |
| Workspace authorization | Same actor can read the authorized project | Remove membership with the page idle | Protected projection disappears, old source cannot call again, unrelated area stays usable |
| Workspace recovery | A answers and owns the original set | Interrupt B after publication but before the reply | Reconcile the exact operation, show B output under current rights, account for A's resources |
| Notes offline | Start and open a known local package | Remove registry access | Local-file workflow works. A failed remote check cannot replace or erase local state |
| Worker | Run a scheduled operation through its service subject | Withdraw one capability or stop the worker | No new denied effect, no browser dependency, no later schedule after close |
| Existing page | One authorized subscription and command | Reconnect with an old format or stale source | Negotiate a supported format or stop with an explicit reason. No replay loop or hidden data |
| E3 trust limits | Verify a harmless Host-mediated call succeeds | Change scope, authority or effective target | Denial at the real effect. Record cooperative process limits separately. No uncontrolled load in a shared process |
| Cleanup | Observe baseline listeners, pending operations and active generations | Repeat replace, disable and remove | Return to the baseline or identify the exact retained work and owner. A timeout is not a release |

For E1 separately prove refusal while another Host owns the database and
recovery after exclusion of that former writer. Two storage connections
exercising a conditional write are not two authorized Hosts. If authority
is lost while serving, suspend affected operations before taking over again.
Use a persistent database for the claim. An in-memory replay demonstrates
algorithm behavior only.

## Independent author

Two fresh agents that did not build the platform receive only the E5 packed candidates,
their documentation and a user's request in plain words. Each completes three tasks:

1. a tab, a command and stored data with one permission;
2. an extension of another plugin that adds a rule and changes its tab;
3. a move of the first plugin to a changed contract.

Pass: all six results pass `kit check` and their end-to-end scenario, with at most five
rounds of correction, no question to a developer and no reading of platform source. The
person then installs the plugin, sees the correct permission page and uses it. Every
failure is recorded and corrected in the tool or documentation, then a fresh agent
repeats the task.

Record time to the first useful result, corrections, first wrong assumption,
changes outside the extension and private imports. A contribution to a
supported point needs no shell registration edit. For the second app record
product-specific adapters separately from any copied planning, permission
or recovery code. Shared behavior duplicated in a fixture is a finding.

## Scale

1,000 installed plugins with different content, 200 of them connected, 50 running, on the
CI machine for desktop fixtures. First budgets:

| Measure | Budget |
| --- | ---: |
| Added start time of the application, no plugin running | 2 s |
| Added memory, no plugin running | 150 MB |
| Ready list of a place with 50 contributions | 100 ms |
| `explain`, `impact`, `path` | 100 ms |
| Preview of one update with its effect on others | 1 s |
| Enabling, disabling or updating one plugin, without download and its own work | 1 s |
| One failed plugin | Other 999 work |

These are goals chosen before measurement, not results. A budget may change only with a
recorded measurement and reason in the same pull request.

### Measurements for E4

Keep 1,000 installed, 200 connected and 50 active as a named case.
Scheduled jobs are a separate count. Include a second case with 50
schedules and log the actual active population. Also measure zero active
plugins and increasing active populations. Report installed, eligible,
running, connected, scheduled and watched counts separately. Never infer
capacity for 1,000 running plugins from an inventory of 1,000.

Use a fixed seed, install through the public API, warm up and collect ten
runs per case. Compare medians to the budgets above and show the worst run
and raw observations. Split cold start, no-change settle, a long chain,
a cycle, a wide fan-out, one failed provider and a change affecting 100
dependants. Report selection passes, storage reads, first reply bytes,
remaining subscriptions, old generations and memory after repeated changes.
Keep the first page within the protocol budget. One failed independent
plugin leaves 999 usable. Required dependants of a failed provider wait
with a reason. Profile a missed budget before changing the algorithm.

## Rules for honest results

- Real database, processes, browsers and restarts. Only outside services are
  replaced.
- Desktop on macOS, Windows and Linux. For the later phone profile use an iOS simulator and an Android emulator. A phone support claim also requires devices.
- A scenario proves one important result. The same fact is not repeated in unit
  tests.
- Skipped is reported as skipped.

## What fixtures do not show

Habits of real users, real load, application store review and surprises of old code.
The contract stays on `0.x` until the first real application confirms it.

## Exit

All scenarios that are not marked "later" pass from installed archives on the listed systems, two independent
reviews cover permissions and update recovery, and open limits are written in
the release notes. Then the owner chooses the first application.

## Size

Applications 1,800-3,000 lines, plugins 1,000-1,700, scenarios 1,500-2,500. They are
built with the step that needs them, not at the end.
