import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Caller } from "../../installations/contracts/subject.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"

export interface ForeignState {
  readonly state: string
  readonly itemKey: Json | undefined
}

export interface GuardedStates extends PluginStates {
  readonly watchForeign: (request: { readonly area: string; readonly caller: Caller; readonly wanted: ForeignState; readonly cause: Cause }, observer: {
    readonly value: (value: Json) => void; readonly refused: (failure: CallFailed) => void
  }) => Effect.Effect<void, CallFailed, Scope.Scope>
  /** A state of another plugin in the area, read as the contribution. */
  readonly readForeign: (area: string, caller: Caller, wanted: ForeignState, cause: Cause) => Effect.Effect<Json, CallFailed>
}
