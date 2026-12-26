import type { Effect } from "effect"
import type { AnswerGrant } from "../../domain/to-grants.ts"
import type { AskedObject, Person } from "../../domain/merge.ts"
import type { StorageFailure, ValueFailure } from "./failures.ts"

export interface Grants {
  readonly add: (
    key: { readonly area: string; readonly plugin: string },
    grants: readonly AnswerGrant[],
  ) => Effect.Effect<void, StorageFailure | ValueFailure>
}
export interface History {
  readonly decided: (line: {
    readonly area: string
    readonly plugin: string
    readonly by: Person
    readonly what: string
    readonly target?: string
    readonly objects: readonly AskedObject[]
  }) => Effect.Effect<void, StorageFailure>
}
export interface Rights {
  readonly may: (
    subject: Person,
    area: string,
    questions: readonly { readonly action: string; readonly effect: "change" }[],
  ) => Promise<readonly boolean[]>
}
