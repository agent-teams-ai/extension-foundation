# @extension-foundation/kit

The author kit of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md), admitted by
[ADR-0030](../../docs/decisions/0030-author-kit-package.md). Not published.

`packArchive` writes a plugin as an npm tarball whose `plugin.json` is the canonical JSON of its manifest.
`generateContract` writes the contract package `<plugin name>-contract` of a manifest: `index.js`, `index.d.ts`,
`package.json` and `contract.json` with the fingerprint of what others rely on. The same manifest gives the same
bytes. An export is named after the last segment of the ID in camel case, so `acme/projects/create-task` is
`createTask`.
