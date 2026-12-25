import type { EffectKind, Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Cause } from "./running.ts"

export interface AccessRequest {
  readonly area: string
  readonly target: string
  readonly input: Json
  readonly caller?: string
  readonly cause: Cause
}
export interface Access {
  readonly decide: (request: AccessRequest) => Effect.Effect<"allowed" | "denied">
}
export interface Capabilities {
  readonly list: () => readonly { readonly id: string; readonly effect: EffectKind }[]
}
