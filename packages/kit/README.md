# @extension-foundation/kit

The author kit of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md), admitted by
[ADR-0030](../../docs/decisions/0030-author-kit-package.md). Not published.

`packArchive` writes a plugin as an npm tarball whose `plugin.json` is the canonical JSON of its manifest.
`generateContract` writes the contract package `<plugin name>-contract` of a manifest: `index.js`, `index.d.ts`,
`package.json` and `contract.json` with the fingerprint of what others rely on. The same manifest gives the same
bytes. The exports carry the names the author gave them, which the manifest keeps as `exportName`.

The command `extension-kit` creates a plugin (`create`), checks it (`check`) and packs it (`pack`). The library
functions behind it are `createPlugin`, `checkPlugin` and `packPlugin`.

`describe [<package> ...]` lists what the packages of a folder let a plugin extend, each with an example. `use
<owner>/<name>[@<version>]` or `use <archive.tgz>` adds the contract package of another plugin to `devDependencies`.
It installs nothing: the answer says what to run next.

`buildViews` writes the files of one view: `web.js` with its own React, `shared.js` for an application that has React,
and one style file. Names of animations, fonts and `*.module.css` classes get a prefix of the plugin. A name that the
author writes as a string in JSX (`style={{ animationName: "spin" }}`) is not renamed.

## Moving to explicit project trust

`check`, `pack` and `describe` now require a decision from the caller on each invocation.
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
to cancel a running check. `create` and reading an archive with `use` do not need this flag.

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
Uppercase letters, `+` and a final dot in the version become `_` followed by
their hexadecimal character code. This keeps versions distinct even on
case-insensitive filesystems. A different file at the same path is a conflict.
Cancellation stops new publications and reports any complete files already published.

For an existing `file:contracts/*.tgz` dependency, run `extension-kit use` again
with the reviewed **plugin** archive. For example, in the consuming project run

```sh
extension-kit use ../producer/dist/owner-acme/plugin-sample/v-1.0.0/plugin.tgz
```

The dependency now points to
`file:contracts/owner-acme/plugin-sample/v-1.0.0/contract.tgz`.
Keep the adjacent `source.json` with it. It stores a bounded snapshot of the
contract inputs for local comparison. It cannot authenticate the producer.
Install the updated dependencies and review them before running
`extension-kit check --trust-project`. Both `check` and `pack` report missing
inputs and changed bytes without rewriting the dependency or either file.
Resolve conflicting files explicitly before repeating `use`.
