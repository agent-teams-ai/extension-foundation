import type { Json } from "@extension-foundation/core"
import type { Cause } from "effect"

export type CallFailure = Cause.YieldableError & {
  readonly _tag: "CallFailed"
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  readonly detail?: Json
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly call: (code: string, retry: CallFailure["retry"], detail?: Json) => CallFailure
}
