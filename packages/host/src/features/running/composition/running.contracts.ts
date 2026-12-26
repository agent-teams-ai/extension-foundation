import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { HistoryContract, PluginHistoryContract } from "../../history/composition/history.contracts.ts"
import { InstanceFactoryContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { Running } from "../contracts/running.ts"

/** The slots of `running`. */
export { DiagnosticsContract, HistoryContract, InstanceFactoryContract, RightsContract }

export const RunningContract = defineContract<Running>()({ id: "extension-foundation/host/running", revision: 1 })

export interface RunningPorts
  extends CapabilitiesOf<
    | typeof RunningContract
    | typeof InstanceFactoryContract
    | typeof RightsContract
    | typeof HistoryContract
    | typeof PluginHistoryContract
    | typeof DiagnosticsContract
  > {}
