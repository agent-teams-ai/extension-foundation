import type { Json } from "@extension-foundation/core"
import { Data } from "effect"
import type { YieldableError } from "effect/Cause"

export class StartFailed extends Data.TaggedError("StartFailed")<{ readonly reason: "failed" | "already-running" | "stopped" | "stopping"; readonly cause?: unknown }> {}
/** Internal to the Host. `code` is an open list: an unknown code is treated as `failed`. */
export interface CallFailed extends YieldableError {
  readonly _tag: "CallFailed"
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  readonly detail?: Json
}
export const CallFailed = Data.TaggedError("CallFailed") as unknown as new (args: {
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  readonly detail?: Json
}) => CallFailed
