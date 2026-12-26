import type { EffectKind, Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Caller } from "../../access/contracts/capabilities.ts"
import type { Grants } from "../../grants/contracts/grants.ts"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { QuestionGone } from "./errors.ts"

export interface QuestionItem { readonly object: ObjectId | "every"; readonly input: string }
export interface Question {
  readonly id: string; readonly revision: number; readonly key: PluginKey; readonly caller: Caller; readonly target: string
  readonly takesPart?: true; readonly for: string                         // "person:<id>" or "managers"
  readonly effect: EffectKind; readonly importance: "ordinary" | "important"; readonly limit?: Json; readonly noLimit?: true
  readonly reads?: readonly string[]; readonly sends?: readonly string[]
  readonly items: readonly QuestionItem[]; readonly more: boolean; readonly activity: string; readonly at: number
}
export type Answer = "once" | "session" | "always" | "no" | "closed"
export interface Questions {
  readonly ask: (question: Omit<Question, "id" | "revision" | "more">) => Effect.Effect<"asked" | "limited", StorageFailed>
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Question[]; readonly limited: readonly string[] }, StorageFailed>
  readonly answer: (area: string, given: { readonly id: string; readonly revision: number; readonly answer: Answer; readonly object?: ObjectId | "every"; readonly everyone?: true; readonly by: Subject }) => Effect.Effect<void, StorageFailed | QuestionGone | InvalidValue>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, StorageFailed>
  readonly moveObject: Grants["moveObject"]
}
