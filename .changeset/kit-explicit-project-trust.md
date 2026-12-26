---
"@extension-foundation/kit": minor
---

Review projects and their tools before running them. For trusted projects, add
`--trust-project` to `check`, `pack` and `describe`, or `trustProject: true` to
`checkPlugin` and `packPlugin`. The Kit now refuses evaluation without caller
consent and rejects incomplete, failed or inconsistent child reports before packing.

Read `pack` output paths from its answer. Artifacts now live in separate
owner, plugin and version directories. Re-run `extension-kit use <plugin.tgz>`
for old local contracts and keep the new adjacent `source.json` input.
Reinstall the updated dependencies. Checks report local drift without rewriting files.
