import type { Effect, Scope } from "effect"
import type { Grants } from "../../grants/contracts/grants.ts"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Answer, Question } from "./question.ts"
import type { QuestionGone } from "./errors.ts"

export type { Answer, Question, QuestionItem } from "./question.ts"

export interface Questions {
  readonly changes: (area: string, listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly ask: (question: Omit<Question, "id" | "revision" | "more" | "canAnswerOnce">) => Effect.Effect<"asked" | "limited", StorageFailed>
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Question[]; readonly limited: readonly string[] }, StorageFailed>
  readonly answer: (area: string, given: { readonly id: string; readonly revision: number; readonly answer: Answer; readonly object?: ObjectId | "every"; readonly everyone?: true; readonly by: Subject }) => Effect.Effect<void, StorageFailed | QuestionGone | InvalidValue>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, StorageFailed>
  readonly moveObject: Grants["moveObject"]
}
