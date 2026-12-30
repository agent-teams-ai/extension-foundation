import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import { AccessContract } from "../../access/composition/access.contracts.ts"
import { PluginStatesContract } from "../../installations/composition/installations.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { GuardedStates } from "../contracts/guarded-states.ts"

/** The slots of `guarded-states`. */
export { GrantsContract, AccessContract, PluginStatesContract, RightsContract }

/** Revision 3 adds the owner-issued StateCorrupt own-read failure after fresh binding and rights checks. */
export const GuardedStatesContract = defineContract<GuardedStates>()({ id: "extension-foundation/host/guarded-states", revision: 3 })

export interface GuardedStatesPorts
  extends CapabilitiesOf<
    | typeof GuardedStatesContract
    | typeof PluginStatesContract
    | typeof GrantsContract
    | typeof AccessContract
    | typeof RightsContract
  > {}
