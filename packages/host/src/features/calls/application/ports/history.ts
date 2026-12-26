import type { EffectKind, Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { ObjectRef } from "../../domain/touched.ts"
import type { Caller, Subject } from "./access.ts"

export interface Started {
  readonly area: string
  readonly activity: string
  readonly outer?: string
  readonly root: string
  readonly subject: Subject
  readonly caller?: Caller
  readonly target: string
  readonly effect: EffectKind
  readonly objects: readonly ObjectRef[]
}
export interface Outcome {
  readonly code: string
  readonly objects?: readonly ObjectRef[]
  readonly unknownObjects?: true
}
export interface HistoryPort {
  readonly start: (line: Started) => Effect.Effect<void, unknown>
  readonly finish: (activity: string, outcome: Outcome) => Effect.Effect<{ readonly done: readonly Json[] }>
}
