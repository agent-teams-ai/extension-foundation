import type { Effect } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Connection, ConnectionDisplayPolicy as VisibilityPolicy } from "../../commands/contracts/connection.ts"
export type { Connection } from "../../commands/contracts/connection.ts"
import type { CommandFailure } from "../../commands/contracts/commands.ts"
import type { HostError } from "../../commands/contracts/host-error.ts"
import type { AssetRequest } from "./messages.ts"

/** Server-only attachment policy; delivery remains owned by this connection. */
export interface ConnectionDisplayPolicy<Assets> extends VisibilityPolicy {
  readonly assets?: Assets
  /** Trusted application-only opt-in, only when an asset owner is configured. */
  readonly claims?: (facet: ClaimFacet) => void
}

/** Trusted application adapter only; claim ACKs are separate from renderer message IDs. */
interface ClaimWriter {
  readonly sendFrame: (text: string) => Promise<void>
  readonly onRetired: (listener: () => void) => () => void
}
export interface ClaimFacet {
  readonly issue: (request: Omit<AssetRequest, "kind" | "id">) => Promise<string>
  readonly consume: (claim: string, writer: ClaimWriter) => Promise<void>
  readonly ack: (claim: string, offset: number) => void
  readonly stop: (claim: string) => void
}

export interface Connections<Assets> {
  readonly open: (area: string, by: Subject, send: (text: string) => void, display?: ConnectionDisplayPolicy<Assets>) => Effect.Effect<Connection, CommandFailure>
  /** Stops admission synchronously; observes the same retained cleanup on every invocation. */
  readonly close: () => Effect.Effect<void, HostError>
}
