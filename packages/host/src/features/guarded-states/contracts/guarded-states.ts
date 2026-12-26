import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Caller } from "../../access/contracts/capabilities.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"

export interface GuardedStates extends PluginStates {
  readonly readForeign: (caller: Caller, state: string, itemKey: Json | undefined, cause: Cause) => Effect.Effect<Json, CallFailed>
}
