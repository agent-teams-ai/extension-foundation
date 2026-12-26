// What the application sees of a question; nothing here needs Effect.
import type { EffectKind, Json } from "@extension-foundation/core"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Caller } from "../../installations/contracts/subject.ts"

export interface QuestionItem {
  readonly object: ObjectId | "every"
  /** Absent: the final input is not known yet, so there is no one-time answer. */
  readonly input?: string
}
export interface Question {
  readonly id: string; readonly revision: number; readonly key: { readonly area: string; readonly plugin: string }; readonly caller: Caller; readonly target: string
  readonly takesPart?: true; readonly for: string                         // "person:<id>" or "managers"
  readonly effect: EffectKind; readonly importance: "ordinary" | "important"; readonly limit?: Json; readonly noLimit?: true
  readonly reads?: readonly string[]; readonly sends?: readonly string[]
  /** A personal one-time decision is available for all shown items together. */
  readonly canAnswerOnce: boolean
  readonly items: readonly QuestionItem[]; readonly more: boolean; readonly activity: string; readonly at: number
}
export type Answer = "once" | "session" | "always" | "no" | "closed"
