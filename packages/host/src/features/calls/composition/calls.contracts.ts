import { RootLifetimeContract } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
import type { RootLifetimeContracts } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
export { RootLifetimeContract }
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import { ActionsContract } from "../../actions/composition/actions.contracts.ts"
import { HistoryContract } from "../../history/composition/history.contracts.ts"
import type { Calls } from "../contracts/calls.ts"

/** The slots of `calls`. */
export { AccessContract, ActionsContract, CapabilitiesContract, HistoryContract }

export const CallsContract = defineContract<Calls>()({ id: "extension-foundation/host/calls", revision: 6 })

export interface CallsPorts extends CapabilitiesOf<RootLifetimeContracts>, CapabilitiesOf<
  | typeof CallsContract
  | typeof ActionsContract
  | typeof AccessContract
  | typeof CapabilitiesContract
  | typeof HistoryContract
> {}
