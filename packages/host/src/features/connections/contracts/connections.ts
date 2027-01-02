import type { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import type { NestedItem, ViewCallResult } from "../../commands/contracts/view.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Connection } from "../../commands/contracts/connection.ts"
export type { Connection } from "../../commands/contracts/connection.ts"
import type { CommandFailure } from "../../commands/contracts/commands.ts"
import type { HostError } from "../../commands/contracts/host-error.ts"
import type { ClaimFacet } from "./claim.ts"
import type { ViewItem } from "./messages.ts"
import type { ConnectionDisplayPolicy } from "./display.ts"
export type { ConnectionDisplayPolicy } from "./display.ts"

/** An internal, scoped child; no method or authority is serialized to a page. */
export interface ChildOpening {
  /** App-only data projection; it contains no Host source reference. */
  readonly presentation: Omit<ViewItem, "from">
  readonly input: Json
  readonly signal: AbortSignal
  readonly current: () => boolean
  readonly call: (target: string, input: Json, open: readonly ObjectId[]) => Effect.Effect<ViewCallResult, CallFailed>
  /** Claims are bound to this child and cannot name another source. */
  readonly assets: { readonly issue: (view: number, part: "web" | "style") => ReturnType<ClaimFacet["issue"]>; readonly consume: ClaimFacet["consume"]; readonly ack: ClaimFacet["ack"]; readonly stop: ClaimFacet["stop"] }
  readonly close: () => Promise<void>
}
/** Trusted composition only; each child is separately admitted and scoped. */
export interface OpeningOwner {
  /** Connection liveness only; inspection separately rechecks parent generation. */
  readonly connectionOpen: () => boolean
  readonly inspectChildren: (place: string, input: Json) => Effect.Effect<readonly NestedItem[], CommandFailure>
  readonly openChild: (place: string, input: Json, contribution: string) => Effect.Effect<ChildOpening, CommandFailure>
}
export interface OpenConnectionInput<Assets> {
  readonly area: string
  readonly by: Subject
  readonly send: (text: string) => void
  readonly display?: ConnectionDisplayPolicy<Assets>
  readonly owned?: (owner: OpeningOwner) => void
}
export interface Connections<Assets> {
  readonly open: (input: OpenConnectionInput<Assets>) => Effect.Effect<Connection, CommandFailure>
  /** Stops admission synchronously; observes the same retained cleanup on every invocation. */
  readonly close: () => Effect.Effect<void, HostError>
}
