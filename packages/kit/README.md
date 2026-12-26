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
