---
"@extension-foundation/core": minor
"@extension-foundation/kit": patch
"@extension-foundation/host": patch
---

Share portable package entry and complete inventory validation through
`createPackageEntryGate`, `checkPackageContents` and `packageLimits` in core.
Host and Kit now reject the same malformed packages before installation or
contract generation. IO, hashing and source trust remain adapter responsibilities.
