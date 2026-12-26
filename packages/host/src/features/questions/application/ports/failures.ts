import type { Cause } from "effect"

export type StorageFailure = Cause.YieldableError & {
  readonly _tag: "StorageFailed"
  readonly cause: unknown
}
export type GoneFailure = Cause.YieldableError & {
  readonly _tag: "QuestionGone"
  readonly id: string
}
export type ValueFailure = Cause.YieldableError & {
  readonly _tag: "InvalidValue"
  readonly target: string
  readonly problems: readonly string[]
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => StorageFailure
  readonly gone: (id: string) => GoneFailure
  readonly value: (target: string, problems: readonly string[]) => ValueFailure
}
