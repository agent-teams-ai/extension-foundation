---
id: architecture.plugin-platform-author-and-agent-tools
type: architecture
status: proposed
owner: architecture/tooling
summary: One kit library with a thin command line that a person and a coding agent use to create, check, try and update plugins.
related:
  - ADR-0024
---

# Plugin Author And Agent Tools

## Purpose

A person or a coding agent writes a working plugin from public materials, without
the application's source code.

## Commands

| Command | Result | Step |
| --- | --- | --- |
| `create` | Files of a plugin for chosen places, capabilities and view; `--universal` separates [logic and views](logic-and-views.md) | 3 |
| `check` | Types, manifest, needs; with `use` also the difference of a contract; later also trial runs and the first-day proof | 3, 10, later |
| `describe` | Which places and capabilities this application has, with examples | 10 |
| `discover` | Finds applications and plugins to extend | later |
| `use` | Adds another plugin's contract | 10 |
| `preview` | What will change in the application, without running code | later |
| `try` | Runs the packaged plugin with the real Host in a disposable trial with emulated data | 10 |
| `update` | Edits needed for a new contract | later |
| `explain` | Why something is off, refused or in conflict | later |

- Answers are JSON with stable codes, a size limit and an "incomplete" mark. The
  command line prints the same data for people.
- An error states the file, what is wrong and one way to correct it.
- `check` proposes removing unused needs and names missing ones.
- Later `check` also runs the first-day proof from
  [needs](needs-permissions-and-commands.md#first-day-proof) and mounts components in
  a shadow root and in a frame.
- `update` proposes edits and never applies them to a published plugin.
- An MCP server is not required. If one is wanted, it wraps the same library.

## Authoring trust boundary

H1 covers `authoring/process.ts`, `sandbox.ts`, `check.ts`, `output.ts`
and the contract reader. Reuse one process-result decoder and separate
closed schemas for plugin, step and contract reports. Distinguish inert
metadata from commands that execute a project's code.

1. Construct a minimal environment for each child role. Exclude parent
   credentials, runtime options and unrelated tool configuration. Bound
   time and bytes while reading. Use the same policy for step examples.
2. Require an eligible [execution profile](execution-and-isolation.md#kit-profiles)
   before evaluation. The project cannot opt itself into a more trusted
   profile. A static description of an archive must not import its code.
3. Require a successful exit and exactly one complete result of the expected
   kind. Output framing does not confer trust. Map invalid results and broken
   failure reports to stable diagnostics without raw child output.
4. Validate reported project-relative sources before bundling. Derive every
   output name in the parent. Check identity, containment, uniqueness and
   expected bytes before staging examples. Reject a missing file instead
   of substituting empty content. Keep final manifest validation after
   calculating step metadata.
5. Share the [structural archive rules](manifest-package-and-catalog.md#one-structural-decision).
   Require the same outcome for duplicate entries and mismatched metadata.

## Author journey

Use `describe` to locate a supported point, see its owner, input,
permitted actions and smallest importable example. Include discoverable
empty points. Follow `use` with the actual package-manager command.
Report the selected immutable contract and any changed dependency.
`check --against` shares the Host data planner and identifies the exact
state, missing transformation and smallest corrective edit. A meaning
change still needs the author's explicit declaration.

K2b runs the packaged Host through its trial entry. Keep Kit independent
of Host imports. Use tagged results in the trial plan. A `value` carries
one JSON result, including a list or an object containing `code`. A
`refusal` carries the error code. A `sequence` contains at least one
tagged value or refusal and repeats the last answer after exhaustion.
Validate the chosen output against the capability contract. Missing HTTP
answers refuse. Never fall back to real network access in the adapter.

Bound internal trial collection to 10 MB and console text to 64 KB.
Bound the public answer to 256 KB including framing. Drop complete
low-priority entries, mark the answer incomplete and retain the failing
step, code and safe correction. Do not truncate serialized JSON in the
middle. K2c uses [page draft ownership](interface-and-places.md#view-lifetime)
and distinguishes permission refusal, missing dependency, failed adoption
and unresolved publication. No trial credentials or grants enter an app.

## What an agent may do

An agent creates, checks and tries. Installing for the user, granting permissions
and publishing remain the user's actions. Text from a plugin is data for the agent,
not instructions.

## Reuse

| Existing part | Use |
| --- | --- |
| TEST kit `review-authoring-kit-v1` | Command names, JSON answers and experience. Code only after review: it knows one contract and one platform. Removed after the templates move |
| Engineering Foundation `checkPackedSdk` | In this repository's CI only: `core`, `host`, `kit` and one contract package generated by `kit` |
| esbuild | Bundling |

The published `kit` does not depend on Engineering Foundation. That package is
development tooling of our repositories and brings its own compiler and package manager
requirements, which an outside author should not receive. An author does not need its
checks: a plugin is one bundled package that `kit check` runs, and a contract package is
fully generated, so checking the generator once in our CI is enough. The author may use
npm, pnpm, Yarn or Bun. The general SDK plan has its own owner in Engineering Foundation
and does not know about plugins.

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| K1, step 3 | `create`, `check` with the borders of logic, packing | Trial runs | 500-850 |
| K2a, step 10 | `describe` and `use`. H1 corrects execution, archive handling and identity | Publishing | Delivered baseline |
| D6, step 7 | `check --against` and data compatibility guide. M6 separately owns contract drift in step 10 | Automatic migration inference | With D3 |
| K2b, step 10 | Headless trial with the real Host, isolated trial data and tagged answers | UI | 500–800 |
| K2c, step 10 | Page trial after K2b, I7 and I8b | App installation | 300–500 |
| K4, later | `discover`, `preview`, `explain`, `update`, `showSpots` | Publishing | 400–800 |

Use the [order of work](README.md#order-of-work) for dependencies.
Coordinate M6 with `check` so `contract-outdated` is reported for altered
contract bytes. Keep this distinct from data conversion diagnostics.

## Checks

1. The [independent author check](fixtures-and-end-to-end.md#independent-author) passes.
2. Ten typical mistakes each give one clear error with a correction.
3. A changed local contract produces `contract-outdated`. Automated edit proposals belong to K4.
4. `create`, `check` and `try` work on macOS, Windows and Linux.
5. Large answers stay within the limit and are marked incomplete.
