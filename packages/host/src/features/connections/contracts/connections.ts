import type { Effect } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Connection, ConnectionDisplayPolicy as VisibilityPolicy } from "../../commands/contracts/connection.ts"
import type { AssetDelivery } from "../domain/asset.ts"
export type { Connection } from "../../commands/contracts/connection.ts"
import type { CommandFailure } from "../../commands/contracts/commands.ts"
import type { HostError } from "../../commands/contracts/host-error.ts"
export type { AssetDelivery, AssetLease } from "../domain/asset.ts"

/** Server-only attachment policy; delivery remains owned by this connection. */
export interface ConnectionDisplayPolicy extends VisibilityPolicy { readonly assets?: AssetDelivery }

export interface Connections {
  readonly open: (area: string, by: Subject, send: (text: string) => void, display?: ConnectionDisplayPolicy) => Effect.Effect<Connection, CommandFailure>
  /** Stops admission synchronously; observes the same retained cleanup on every invocation. */
  readonly close: () => Effect.Effect<void, HostError>
}
