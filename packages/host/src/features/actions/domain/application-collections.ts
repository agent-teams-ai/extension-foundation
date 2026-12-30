import type { Json, JsonSchema } from "@extension-foundation/core"

/** The Host borrows these immutable declarations from its application root. */
export interface ApplicationCollection {
  readonly area: string
  readonly id: string
  readonly contract: string
  readonly input: JsonSchema
  readonly finding: JsonSchema
  readonly builtIn: { readonly id: string; readonly run: (input: Json, signal: AbortSignal) => Promise<Json | null> }
  readonly order: readonly string[]
}
export type ApplicationCollections = readonly ApplicationCollection[]
