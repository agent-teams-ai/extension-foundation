import type { PackageContents } from "@extension-foundation/core"

/** The tuple must come from the verified manifest, not a requester's assertion. */
export interface PluginFile {
  readonly packageDigest: string
  readonly path: string
  readonly fileDigest: string
  readonly size: number
}

/** A missing, corrupt or mismatched resource. It confers no installation authority. */
export class PluginFileUnavailable extends Error {
  readonly code = "resource-unavailable" as const
  constructor() { super("plugin resource unavailable"); this.name = "PluginFileUnavailable" }
}

/**
 * Storage custody only: digest knowledge is not authority to deliver a resource.
 * A future Host delivery path must recheck source, installation, generation,
 * connection and contribution authorization before and after every read. It owns
 * weighted live-copy admission with no queue or cache, releasing a reservation
 * only on actual I/O settlement. Limits require measurement before production use.
 * Missing verified rows are unavailable; implementations must not fall back to
 * loading an executable pathname or automatically repair existing installations.
 */
export interface PluginFiles {
  readonly put: (contents: PackageContents) => Promise<void>
  readonly read: (file: PluginFile, signal: AbortSignal) => Promise<Uint8Array>
  readonly load: (digest: string, path: string) => Promise<unknown>
  readonly remove: (digest: string) => Promise<void>
}
