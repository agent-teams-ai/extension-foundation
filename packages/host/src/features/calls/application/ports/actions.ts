import type { RootLease } from "./call.ts"
import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Request } from "./access.ts"

export interface ActionsPort<Failure> {
  readonly prepareWait: (request: Request) => { readonly current: () => boolean; readonly wait: Effect.Effect<boolean> } | undefined
  readonly capture: (request: Request, options?: { readonly lifetime?: RootLease }) => { readonly shape: { readonly input: string; readonly output: string }; readonly current: () => boolean; readonly finalize?: (value: Json) => Json; readonly run: (request: Request, lifetime: RootLease) => Effect.Effect<Json, Failure>; readonly release: Effect.Effect<void> } | undefined
  readonly describe: (area: string, operation: string) =>
    { readonly input: JsonSchema; readonly output: JsonSchema; readonly long: boolean; readonly effect: EffectKind } | undefined
  readonly run: (request: Request) => Effect.Effect<Json, Failure>
}
