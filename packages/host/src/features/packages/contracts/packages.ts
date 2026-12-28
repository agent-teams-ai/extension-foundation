import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { PackageRefused } from "./errors.ts"

/** A package whose every file was checked against its manifest. Nothing has been written to disk. */
export interface CheckedPackage {
  readonly digest: string
  readonly manifest: Manifest
  readonly files: ReadonlyMap<string, Uint8Array>
}
/** `source` is a reference such as `file:/abs/a.tgz` or `npm:@acme/projects@1.2.0`. */
export type { SourceVersion } from "./source.ts"
import type { SourceVersion } from "./source.ts"
export interface Packages {
  readonly versions: (source: string, signal: AbortSignal) => Effect.Effect<readonly SourceVersion[], PackageRefused>
  readonly open: (source: string, signal: AbortSignal) => Effect.Effect<CheckedPackage, PackageRefused>
}
