import type { OrdinaryDraftField } from "./view-data.ts"
import type { PluginFile } from "../../plugin-instance/contracts/files.ts"

/** One authenticated attachment. Closing invalidates admission before awaiting cleanup. */
export interface Connection {
  readonly receive: (text: string) => void
  readonly close: () => Promise<void>
}

/** Server-only display policy, copied before connection acquisition. It never expands read access.
 * Only explicitly opted-in ordinary fields of an OWN state can receive draft hints.
 * Foreign states, settings, secrets, unsupported schemas or missing facts receive none.
 * Hints compare a person's installation/object/field and exact current artifact/schema;
 * replacement bytes, data sets or schemas deliberately discard pending drafts.
 */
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
export interface ConnectionDisplayPolicy {
  readonly ordinaryDraftFields?: readonly OrdinaryDraftField[]
  /** Explicitly configured only for a qualified asset delivery owner. */
  readonly assets?: AssetDelivery
}
