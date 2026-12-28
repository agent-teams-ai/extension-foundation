import { Data } from "effect"

export class MigrationFailed extends Data.TaggedError("MigrationFailed")<{
  readonly state: string; readonly step?: string; readonly reason: "file" | "error" | "timeout" | "bad-value" | "one-way"
}> {}
