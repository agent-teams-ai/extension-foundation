# @extension-foundation/host

## 0.4.0

### Patch Changes

- Updated dependencies [5b45430]
  - @extension-foundation/core@0.4.0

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
