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
| Workspace | Web, desktop and phone; server; PostgreSQL; React and Tamagui; two organizations | The main journey; its own features are plugins |
| Notes | Until step 8a a program without a window, then desktop; no server; SQLite through MikroORM; one user | No server, login or network is needed. It is not a pattern for products, where the organization uses PostgreSQL |
| Worker | Server and background work, no interface | The platform does not bring an interface with it |
| Existing site | Vue with another component library, own menus | Plugins can be added to a finished application |

Workspace has only the installation area and the default "one owner" port at first.
Roles are added with the first real application that has teams.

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
   implementation and the phone; one connector written as a separate plugin by another author.
7. With `change`, `check`, `wrap` and `replace`.
8. Own components with four UI libraries, one of which needs a frame.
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

## Independent author

Two fresh agents that did not build the platform receive only the published packages,
their documentation and a user's request in plain words. Each completes three tasks:

1. a tab, a command and stored data with one permission;
2. an extension of another plugin that adds a rule and changes its tab;
3. a move of the first plugin to a changed contract.

Pass: all six results pass `kit check` and their end-to-end scenario, with at most five
rounds of correction, no question to a developer and no reading of platform source. The
person then installs the plugin, sees the correct permission page and uses it. Every
failure is recorded and corrected in the tool or documentation, then a fresh agent
repeats the task.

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

## Rules for honest results

- Real database, processes, browsers and restarts. Only outside services are
  replaced.
- Desktop on macOS, Windows and Linux. Phone on an iOS simulator and an Android
  emulator; a claim of support also needs devices.
- A scenario proves one important result. The same fact is not repeated in unit
  tests.
- Skipped is reported as skipped.

## What fixtures do not show

Habits of real users, real load, application store review and surprises of old code.
The contract stays on `0.x` until the first real application confirms it.

## Exit

All scenarios that are not marked "later" pass from installed archives on the listed systems, an independent
reader has reviewed permissions and update recovery, and open limits are written in
the release notes. Then the owner chooses the first application.

## Size

Applications 1,800-3,000 lines, plugins 1,000-1,700, scenarios 1,500-2,500. They are
built with the step that needs them, not at the end.
