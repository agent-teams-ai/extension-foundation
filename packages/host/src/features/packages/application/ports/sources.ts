import type { RefusalCode } from "../../domain/codes.ts"
import type { Sha256, Unpacked } from "../../domain/contents.ts"

export interface Source {
  /** Safe only within this adapter instance and visibility context; omit to disable caching. */
  readonly versionKey?: (reference: string) => string
  readonly versions?: (reference: string, signal: AbortSignal) => Promise<readonly SourceVersion[]>
  readonly name: string
  readonly read: (reference: string, signal: AbortSignal) => Promise<Uint8Array>
}
/** Unpacks an archive into memory and refuses it as soon as one entry breaks a rule. */
export type Unpack = (archive: Uint8Array) => Promise<{ readonly files: Unpacked } | { readonly code: RefusalCode }>

export interface OpenDependencies {
  readonly sources: ReadonlyMap<string, Source>
  readonly unpack: Unpack
  readonly sha256: Sha256
}

export interface SourceVersion { readonly version: string; readonly reference: string; readonly at: number }
