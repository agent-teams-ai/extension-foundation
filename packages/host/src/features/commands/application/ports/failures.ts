import type { Json } from "@extension-foundation/core"
import type { Cause } from "effect"

/** What a neighbour may fail with; this layer only passes it on. */
export type Failure = Cause.YieldableError & { readonly _tag?: string }

export type MissingFailure = Cause.YieldableError & {
  readonly _tag: "NotFound"
  readonly target: string
}
export type StorageFailure = Cause.YieldableError & {
  readonly _tag: "StorageFailed"
  readonly cause: unknown
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => Failure
  readonly revision: (target: string) => Failure
  readonly notFound: (target: string) => Failure
  readonly refused: (code: string, detail?: Json) => Error
}
