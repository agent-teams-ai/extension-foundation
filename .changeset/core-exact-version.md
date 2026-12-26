---
"@extension-foundation/core": patch
---

`readManifest` refuses a `version` or `builtWith` that is not an exact version. Both are written into file names and
package files. `isVersion` is exported.
