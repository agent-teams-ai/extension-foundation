import type { EffectKind } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Caller } from "./access.ts"
import type { Subject } from "./running.ts"

export interface History {
  readonly start: (line: {
    readonly area: string
    readonly activity: string
    readonly outer?: string
    readonly root: string
    readonly subject: Subject
    readonly caller?: Caller
    readonly target: string
    readonly effect: EffectKind
    readonly objects: readonly never[]
  }) => Effect.Effect<void, unknown>
  readonly finish: (activity: string, result: { readonly code: string }) => Effect.Effect<unknown>
}
