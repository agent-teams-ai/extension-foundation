import type { EffectKind, Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Needed } from "../../domain/objects.ts"
import type { Caller } from "./access.ts"
import type { PluginKey } from "./grants.ts"

export interface Draft {
  readonly key: PluginKey
  readonly caller: Caller
  readonly target: string
  readonly takesPart?: true
  readonly for: string
  readonly effect: EffectKind
  readonly importance: "ordinary" | "important"
  readonly limit?: Json
  readonly noLimit?: true
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly items: readonly { readonly object: Needed; readonly input?: string }[]
  readonly activity: string
}
export interface Questions {
  readonly ask: (question: Draft & { readonly at: number }) => Effect.Effect<"asked" | "limited", unknown>
}
