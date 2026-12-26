import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Caller } from "../../installations/contracts/subject.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"

export interface ForeignState {
  readonly state: string
  readonly itemKey: Json | undefined
}

export interface GuardedStates extends PluginStates {
  /** A state of another plugin in the area, read as the contribution. */
  readonly readForeign: (area: string, caller: Caller, wanted: ForeignState, cause: Cause) => Effect.Effect<Json, CallFailed>
}
