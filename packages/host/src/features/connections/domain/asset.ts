import type { PluginFile } from "@extension-foundation/core"

/** Trusted TEST cohort selected from the application's verified archive, never renderer input. */
export interface ClaimScope {
  readonly packageDigest: string
  readonly contribution: string
  readonly view: number
  readonly part: "web" | "style"
}

/** Trusted owner admits all read and encoding custody before any asset allocation. */
export interface AssetLease {
  /** Authenticates the complete tuple and returns detached bytes; cancellation cannot release unsettled I/O. */
  readonly read: (file: PluginFile, signal: AbortSignal) => Promise<Uint8Array>
  /** Settles only after all work and copies retained by this lease have actually settled. */
  readonly close: () => Promise<void>
}
export interface AssetDelivery {
  /** Reserves the complete read and all live frame/encoding copies, including transport copies.
   * No waiting queue: absence means retriable overload before read or allocation. */
  readonly acquire: (bytes: number, maxFrame: number) => AssetLease | undefined
  /** Invocation starts owned dispatch; resolves or rejects only after local write settlement or custody transfer. */
  readonly sendFrame: (text: string) => Promise<void>
  /** Reports only proved terminal transport retirement; synchronous if already retired.
   * The idempotent unsubscribe prevents further callbacks. */
  readonly onRetired: (listener: () => void) => () => void
}
