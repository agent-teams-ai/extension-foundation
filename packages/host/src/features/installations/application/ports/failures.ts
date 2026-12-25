import type { Cause } from "effect"

export type StorageFailure = Cause.YieldableError & {
  readonly _tag: "StorageFailed"
  readonly cause: unknown
}
export type RevisionFailure = Cause.YieldableError & {
  readonly _tag: "RevisionChanged"
  readonly target: string
}
export type MissingFailure = Cause.YieldableError & {
  readonly _tag: "NotFound"
  readonly target: string
}
export type ValueFailure = Cause.YieldableError & {
  readonly _tag: "InvalidValue"
  readonly target: string
  readonly problems: readonly string[]
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => StorageFailure
  readonly revision: (target: string) => RevisionFailure
  readonly missing: (target: string) => MissingFailure
  readonly value: (target: string, problems: readonly string[]) => ValueFailure
}
