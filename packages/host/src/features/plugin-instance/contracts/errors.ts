import type { Json } from "@extension-foundation/core"
import { Data } from "effect"

export class StartFailed extends Data.TaggedError("StartFailed")<{ readonly reason: "failed" | "already-running" | "stopped" | "stopping"; readonly cause?: unknown }> {}
/** Internal to the Host. `code` is an open list: an unknown code is treated as `failed`. */
export class CallFailed extends Data.TaggedError("CallFailed")<{ readonly code: string; readonly retry: "after-grant" | "never" | "later"; readonly detail?: Json }> {}
