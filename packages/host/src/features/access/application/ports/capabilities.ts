import type { EffectKind, JsonSchema } from "@extension-foundation/core"
import type { ObjectSpec } from "../../domain/objects.ts"

export interface Capability {
  readonly id: string
  readonly contract: string
  readonly effect: EffectKind
  readonly input: JsonSchema
  readonly importance?: "ordinary" | "important"
  readonly object?: ObjectSpec
  readonly listed?: true
  readonly only?: { readonly schema: JsonSchema; readonly required: boolean }
  readonly parts?: readonly string[]
}
export interface Capabilities { readonly list: () => readonly Capability[] }
