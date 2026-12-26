import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { AccessContract } from "../../access/composition/access.contracts.ts"
import { PluginStatesContract } from "../../installations/composition/installations.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { GuardedStates } from "../contracts/guarded-states.ts"

/** The slots of `guarded-states`. */
export { AccessContract, PluginStatesContract, RightsContract }

export const GuardedStatesContract = defineContract<GuardedStates>()({ id: "extension-foundation/host/guarded-states", revision: 1 })

export interface GuardedStatesPorts
  extends CapabilitiesOf<
    | typeof GuardedStatesContract
    | typeof PluginStatesContract
    | typeof AccessContract
    | typeof RightsContract
  > {}
