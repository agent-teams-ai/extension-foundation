import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import { ActionsContract } from "../../actions/composition/actions.contracts.ts"
import type { Calls } from "../contracts/calls.ts"

/** The slots of `calls`. */
export { AccessContract, ActionsContract, CapabilitiesContract }

export const CallsContract = defineContract<Calls>()({ id: "extension-foundation/host/calls", revision: 1 })

export interface CallsPorts extends CapabilitiesOf<
  typeof CallsContract | typeof ActionsContract | typeof AccessContract | typeof CapabilitiesContract
> {}
