import type { Problem } from "@extension-foundation/core"
import { Data } from "effect"

export class StorageFailed extends Data.TaggedError("StorageFailed")<{ readonly cause: unknown }> {}
export class RevisionChanged extends Data.TaggedError("RevisionChanged")<{ readonly target: string }> {}
export class NotFound extends Data.TaggedError("NotFound")<{ readonly target: string }> {}
export class InvalidValue extends Data.TaggedError("InvalidValue")<{ readonly target: string; readonly problems: readonly Problem[] }> {}
