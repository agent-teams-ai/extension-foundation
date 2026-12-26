/** A place packages come from. An application may add its own; `read` receives the full reference. */
export interface PackageSource {
  readonly name: string
  readonly read: (reference: string, signal: AbortSignal) => Promise<Uint8Array>
}
