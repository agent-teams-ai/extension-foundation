import { Data } from "effect"
import type { YieldableError } from "effect/Cause"

export interface StorageFailed extends YieldableError { readonly _tag: "StorageFailed"; readonly cause: unknown }
export const StorageFailed = Data.TaggedError("StorageFailed") as unknown as new (args: { readonly cause: unknown }) => StorageFailed
export interface RevisionChanged extends YieldableError { readonly _tag: "RevisionChanged"; readonly target: string }
export const RevisionChanged = Data.TaggedError("RevisionChanged") as unknown as new (args: { readonly target: string }) => RevisionChanged
export interface NotFound extends YieldableError { readonly _tag: "NotFound"; readonly target: string }
export const NotFound = Data.TaggedError("NotFound") as unknown as new (args: { readonly target: string }) => NotFound
export interface InvalidValue extends YieldableError { readonly _tag: "InvalidValue"; readonly target: string; readonly problems: readonly string[] }
export const InvalidValue = Data.TaggedError("InvalidValue") as unknown as new (args: { readonly target: string; readonly problems: readonly string[] }) => InvalidValue
export class SelectionBlocked extends Data.TaggedError("SelectionBlocked")<{
  readonly reason: "pending" | "capacity"; readonly operations: readonly string[]
}> {}

export class AdmissionDenied extends Data.TaggedError("AdmissionDenied")<{
  readonly reason: "timeout"; readonly target: string
}> {}

/** Proven malformed persisted state under the same checked installation/data binding. */
export class StateCorrupt extends Data.TaggedError("StateCorrupt")<{ readonly target: string }> {}
