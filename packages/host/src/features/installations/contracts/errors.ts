import { Data } from "effect"

export class StorageFailed extends Data.TaggedError("StorageFailed")<{ readonly cause: unknown }> {}
export class RevisionChanged extends Data.TaggedError("RevisionChanged")<{ readonly target: string }> {}
export class NotFound extends Data.TaggedError("NotFound")<{ readonly target: string }> {}
export class InvalidValue extends Data.TaggedError("InvalidValue")<{ readonly target: string; readonly problems: readonly string[] }> {}
export class SelectionBlocked extends Data.TaggedError("SelectionBlocked")<{
  readonly reason: "pending" | "capacity"; readonly operations: readonly string[]
}> {}

export class AdmissionDenied extends Data.TaggedError("AdmissionDenied")<{
  readonly reason: "timeout"; readonly target: string
}> {}

/** Proven malformed persisted state under the same checked installation/data binding. */
export class StateCorrupt extends Data.TaggedError("StateCorrupt")<{ readonly target: string }> {}
