/** A place packages come from. An application may add its own; `read` receives the full reference. */
export interface PackageSource {
  /** Safe only within this adapter instance and visibility context; omit to disable caching. */
  readonly versionKey?: (reference: string) => string
  readonly versions?: (reference: string, signal: AbortSignal) => Promise<readonly SourceVersion[]>
  readonly name: string
  readonly read: (reference: string, signal: AbortSignal) => Promise<Uint8Array>
}

export interface SourceVersion { readonly version: string; readonly reference: string; readonly at: number }
