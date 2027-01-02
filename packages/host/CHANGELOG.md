# @extension-foundation/host

## 0.3.2

### Patch Changes

- Adopt the published `live-module-updates` 0.6.1: it rejects durable update admission during shutdown.
- @extension-foundation/core@0.3.2

## 0.3.1

### Patch Changes

- b40fad5: Move the shared GET MODULAR cohort to the published 2027-01-02 npm releases: `@get-modular/core` and `@get-modular/assembly` 0.10.1, `@get-modular/resources` 0.3.2, `@get-modular/conformance` 0.7.2, `@get-modular/effect` 0.4.2 and `@get-modular/observation` 0.3.1. The temporary vendored `file:` archives of the 5303c6b7 local pack are removed; `live-module-updates` stays on the published 0.6.0 until 0.6.1 is released.
- Updated dependencies [b40fad5]
  - @extension-foundation/core@0.3.1

## 0.3.0

### Minor Changes

- First public npm release of the shared plugin Host and the author Kit in the common
  `0.3.0` version. Both install by exact version from npm alongside `core`. The
  intermediate release admits no stable public plugin SPI, production Host or
  authorization claim; see ADR-0033.

### Patch Changes

- 78926ef: Share portable package entry and complete inventory validation through
  `createPackageEntryGate`, `checkPackageContents` and `packageLimits` in core.
  Host and Kit now reject the same malformed packages before installation or
  contract generation. IO, hashing and source trust remain adapter responsibilities.
- Updated dependencies [13ee49b]
- Updated dependencies [97362b3]
- Updated dependencies [5f2a8fc]
- Updated dependencies [96d2769]
- Updated dependencies [e88cdd0]
- Updated dependencies [62575e2]
- Updated dependencies [a82786f]
- Updated dependencies [512adf1]
- Updated dependencies [64d195c]
- Updated dependencies [f9e4bbd]
- Updated dependencies [8561a23]
- Updated dependencies [bf513f1]
- Updated dependencies [8561a23]
- Updated dependencies [dbbe84b]
- Updated dependencies [e8d4e67]
- Updated dependencies [d0a9da6]
- Updated dependencies [953de12]
  - @extension-foundation/core@0.3.0
