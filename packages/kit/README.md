# @extension-foundation/kit

The author kit of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md), admitted by
[ADR-0030](../../docs/decisions/0030-author-kit-package.md) and published as an intermediate `0.x` library
under [ADR-0033](../../docs/decisions/0033-intermediate-public-release-of-host-and-kit.md).

`packArchive` writes a plugin as an npm tarball whose `plugin.json` is the canonical JSON of its manifest.
`generateContract` writes the contract package `<plugin name>-contract` of a manifest: `index.js`, `index.d.ts`,
`package.json` and `contract.json` with the fingerprint of what others rely on. The same manifest gives the same
bytes. The exports carry the names the author gave them, which the manifest keeps as `exportName`.

The command `extension-kit` creates a plugin (`create`), checks it (`check`) packs it (`pack`) and runs a disposable headless trial (`try`). The library
functions behind those commands are `createPlugin`, `checkPlugin`, `packPlugin` and `tryPlugin`.

`describe [<package> ...]` lists what the packages of a folder let a plugin extend, each with an example. `use
<owner>/<name>[@<version>]` or `use <archive.tgz>` adds the contract package of another plugin to `devDependencies`.
It installs nothing: the answer says what to run next.

`buildViews` writes the files of one view: `web.js` with its own React, `shared.js` for an application that has React,
and one style file. Names of animations, fonts and `*.module.css` classes get a prefix of the plugin. A name that the
author writes as a string in JSX (`style={{ animationName: "spin" }}`) is not renamed.

## Moving to explicit project trust

`check`, `pack`, `describe` and `try` require a decision from the caller on each invocation.
They may evaluate the local project, configuration, tools and installed dependencies.
Review that code first. A project cannot grant itself trust in its manifest.
Missing trust returns `project-trust-required` before starting the compiler or importing code.
For a project you trust, run the following commands from its directory.

```sh
extension-kit check --trust-project --json
extension-kit describe --trust-project
extension-kit pack --trust-project --out dist
```

For existing library calls add `trustProject: true` to the options of `checkPlugin` and
`packPlugin` only for a project you have chosen to trust. Pass an optional `signal`
to cancel a running check. `create` and `use` of an archive without external owner references do not need this flag.
When an archive records external owner references, `use` verifies the installed owner exports and their dependency graph
before writing a contract. Review those packages, declare and install the exact owners, and pass
`--trust-project` for that invocation. The project and its dependencies may execute during this check.

This profile is cooperative. Do not use it to inspect unknown code. Kit runs the
compiler and probes with a minimal environment and bounds direct-child output and
execution time. Node permissions and the import guard catch some mistakes. They cannot
guarantee network isolation, process-tree containment or safety against hostile code.
An invalid or incomplete probe report fails with `bad-report`. Correct the import
before packing. A cancelled or failed command grants no permission in an application.

## Moving existing local contract dependencies

`pack --out dist` writes `dist/owner-<owner>/plugin-<name>/v-<version>/plugin.tgz`
and, when the plugin exposes a contract, `contract.tgz` alongside it.
Use the returned paths. Each segment has a prefix to avoid device names.
The returned package digest hashes the canonical manifest, which lists each file's
digest and size. It is not the SHA-256 of the `.tgz` bytes. When handing off an
exact archive, calculate and record the archive's SHA-256 separately.
Uppercase letters, `+` and a final dot in the version become `_` followed by
their hexadecimal character code. This keeps versions distinct even on
case-insensitive filesystems. A different file at the same path is a conflict.
Cancellation stops new publications and reports any complete files already published.

Lockfiles can record local `file:` references relative to the project directory.
Generate or update the lockfile in the destination project before using a frozen
offline install; a copied lockfile may resolve those paths differently.

For an existing `file:contracts/*.tgz` dependency, run `extension-kit use` again
with the reviewed **plugin** archive. For example, in the consuming project run

```sh
extension-kit use ../producer/dist/owner-acme/plugin-sample/v-1.0.0/plugin.tgz --trust-project
```

The dependency now points to
`file:contracts/owner-acme/plugin-sample/v-1.0.0/contract.tgz`.
Keep the adjacent `source.json` with it. It stores a bounded snapshot of the
contract inputs for local comparison. It cannot authenticate the producer.
Install the updated dependencies and review them before running
`extension-kit check --trust-project`. Both `check` and `pack` report missing
inputs and changed bytes without rewriting the dependency or either file.
Resolve conflicting files explicitly before repeating `use`.

## Extending an installed contract

Import the installed contract package and use the exported definitions. For example, when an Acme contract
exports `overviewTab` and `createTask`, a plugin can change the tab's title and check a task without importing
Acme's implementation:

```ts
// plugin.ts
import { definePlugin } from "@extension-foundation/core"
import { overviewTab, createTask } from "@acme/projects-contract"

export default definePlugin({
  id: "example/review",
  contributes: [
    overviewTab.change("rename", { title: "Projects" }),
    createTask.check("title", { run: () => import("./check-title") }),
  ],
})
```

```ts
// check-title.ts
import type { In } from "@extension-foundation/core"
import type { createTask } from "@acme/projects-contract"

export async function run(input: In<typeof createTask>) {
  return input.title.trim() ? true : { refuse: "A title is required" }
}
```

Run `extension-kit check --trust-project` and `extension-kit pack --trust-project --out dist` in the reviewed
author project. Install the dependencies named by its package manager before checking. The generated SDK keeps
used public descriptors and their declared bindings; an old archive without those references must be rebuilt
from its owner source. Owner packages use static ESM imports and literal computed property lookups; unsupported
loaders or unresolved dependency graphs fail the check.

## Publishing a settings type

Settings fields are private to the generated SDK by default. To make a field's type available to an operation's
consumer, set `publicType: true` on that field in the same `defineSettings` declaration. This publishes the field
name and its supported exact structural type, or a `Secret` marker for a secret. The SDK and its recorded
`source.json` do not contain the field's default, title, `sendTo` policy or secret value. The plugin's internal
manifest still contains the original settings needed by its Host. Authorize those settings through the existing
Host policy.

The supported public type subset is plain string, number, integer, boolean and null, plus arrays and objects
built from those types. TypeBox optional, readonly, custom, literal or union types, and schemas with annotations
or value-bearing constraints, are rejected for this projection rather than widened. A setting referenced by a
public dependency binding must itself have an approved public type.

## Trying a packaged plugin without an application

Review the local project, its tools and dependencies before granting project trust.
Install the matching private Host archive in the trial project. Its actual installed
major and minor version must match the project's installed `core`; a missing Host
returns `host-missing`, and a mismatch returns `host-version`. The generated project
lists Host as a development dependency. Host and Kit remain private pending platform
qualification; development version alignment does not authorize publication.

```sh
extension-kit try --trust-project ./my-plugin --json
extension-kit try --trust-project ./my-plugin --plan try.json --with ../base/plugin.tgz --json
```

Repeat `--with` for each required plugin archive. The command checks the project,
including local contract drift (M6), packs into private temporary space and starts
`@extension-foundation/host/trial` from this project's installed Host. Kit itself
imports no Host. It does not run a package manager, change the project, publish a
package or install into an application. The CLI always prints the same JSON answer
as `tryPlugin({ folder, trustProject: true, plan, with, signal })`.

A plan supplies tagged capability responses. Replace the illustrative IDs with
IDs from the installed contracts returned by `describe`.

```json
{
  "answers": {
    "app/projects.read": { "value": [{ "id": "p1" }] },
    "app/issues.create": {
      "sequence": [{ "value": { "code": "saved" } }, { "refusal": "limited" }]
    }
  },
  "settings": { "server": "https://example.test" },
  "permissions": "yes",
  "steps": [{ "call": "me/notes/refresh", "input": {} }]
}
```

A `value` is one response, including an array or an object with a field called
`code`. A `refusal` is a coded failure. A non-empty `sequence` repeats its last
response after exhaustion. Ambiguous tags, unknown capabilities and output schema
mismatches are plan errors before plugin invocation. Ordinary capabilities can use
validated generated samples; their observations are marked `sample`. HTTP needs an
explicit response under `host/http.request`. Without one it returns `denied` with
`no-answer-in-plan`; this adapter has no DNS or connection fallback. The real Host
still validates permissions, origins, settings and outputs.

`permissions: "yes"` is the default simulation. It uses the authenticated disposable
owner and the Host's session-grant commands for applicable declared needs before
invocation. Each step lists those simulated approvals. Unknown nested inputs remain
questions rather than receiving wider access. `permissions: "ask"` supplies no
consent. A denied call reports its questions and never reaches the protected
capability. The trial never retries a whole operation to repair a refusal. It
copies no settings, credentials, state or grants from an application; a new trial
starts fresh.

A step is a `call` with `input`, an `emit` with `data`, or an `after` duration such as
`"1h"`. An optional `expect` names the exact refusal code accepted for that step.
Another error, a successful call or a terminated child cannot satisfy it. Explicit
`after` steps advance an Effect test clock through the Host's normal fixed-grid
schedule. Runs never overlap, and intervals missed while a run is in flight are
not replayed. A single large advance can therefore collapse repetitions when
native asynchronous Host work settles at the new time; it does not promise one
invocation for every elapsed interval. To exercise natural repeated work, use
explicit advances and a plugin's read or completion operation to confirm that the
preceding work settled before advancing again. This adds no trial timer or retry.
Without `steps`, each own operation runs once with validated generated input, then
each registered schedule receives one tick through the normal Host background path,
regardless of its interval. `steps: []` runs nothing.

The report includes step values or refusals, questions, capability response sources,
changed state and diagnostics. A trial process has a 60-second execution deadline.
Evidence collection is limited to 10 MB; console text is discarded and exceeding
64 KB marks the answer incomplete. The final JSON, including framing, is below
256 KB. Whole optional entries are dropped with omitted counts, preserving the
first failed step, its code and correction. Direct writes that damage the report
are rejected; a partial child report never establishes success. Scratch space is
released after confirmed child termination. `cleanup-failed` requires inspecting
the remaining process before retrying.

This is explicitly trusted cooperative execution. Mocked Host capabilities do not
confine arbitrary project code. The production `openHost` path keeps its normal
clock and transport; it does not import the trial or Effect testing services.
Cross-platform and full platform qualification remain separate required evidence.
The page-based `try --open` profile is a later integration.

## Check stored-data changes before release

After reviewing the current project and its dependencies, compare it with the
last released **plugin** archive:

```sh
extension-kit check --trust-project --against ../releases/plugin.tgz --json
```

The library call is `checkPlugin({ folder, trustProject: true, against: archive })`.
The current project follows the normal trusted check, including step examples
and M6 local contract diagnostics. The old archive is read as inert, structurally
checked data. Kit neither imports its code nor runs a migration or reads live
records. An archive for another plugin returns `other-plugin`; damaged input
fails before comparison. No registry version is fetched as a fallback.

The same `dataPlan` and `stateMapping` as the Host identify incompatible values,
changed step history, changed ownership/key bindings, ambiguous sources and every
dropped persistent state, including an inventory with no matched pairs. A renamed
state is matched through its explicit `renamedFrom`; a name reintroduced after
removal starts fresh. Changed released-step bytes are a warning because bundling
can change bytes without changing meaning. Wider values without a new reverse
step produce `rollback-may-fail`.

Without `--against`, `check` makes no statement about released data. Static schemas
cannot prove unchanged meaning or whether a live record was edited. See
[Changing Stored Data](../../docs/architecture/changing-stored-data.md) for named
steps, examples and the distinction between preserving edits and selecting an
earlier snapshot. `contract-outdated` separately reports local contract drift;
it does not decide data compatibility.
