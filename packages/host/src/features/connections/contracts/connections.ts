import type { Effect } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Connection, ConnectionDisplayPolicy } from "../../commands/contracts/connection.ts"
export type { AssetDelivery, Connection, ConnectionDisplayPolicy } from "../../commands/contracts/connection.ts"
export type { PluginFile } from "../../plugin-instance/contracts/files.ts"
import type { CommandFailure } from "../../commands/contracts/commands.ts"
import type { HostError } from "../../commands/contracts/host-error.ts"

export interface Connections {
  readonly open: (area: string, by: Subject, send: (text: string) => void, display?: ConnectionDisplayPolicy) => Effect.Effect<Connection, CommandFailure>
  /** Stops admission synchronously; observes the same retained cleanup on every invocation. */
  readonly close: () => Effect.Effect<void, HostError>
}
