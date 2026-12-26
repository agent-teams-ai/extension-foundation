import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Request } from "./access.ts"

export interface ActionsPort<Failure> {
  readonly describe: (area: string, operation: string) =>
    { readonly input: JsonSchema; readonly output: JsonSchema; readonly long: boolean; readonly effect: EffectKind } | undefined
  readonly run: (request: Request) => Effect.Effect<Json, Failure>
}
