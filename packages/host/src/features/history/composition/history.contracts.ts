import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { InstallationsContract } from "../../installations/composition/installations.contracts.ts"
import type { History, PluginHistory } from "../contracts/history.ts"

/** The slots of `history`. */
export { DiagnosticsContract, InstallationsContract }

export const HistoryContract = defineContract<History>()({ id: "extension-foundation/host/history", revision: 1 })
export const PluginHistoryContract = defineContract<PluginHistory>()({ id: "extension-foundation/host/plugin-history", revision: 1 })

export interface HistoryPorts extends CapabilitiesOf<
  | typeof HistoryContract
  | typeof PluginHistoryContract
  | typeof InstallationsContract
  | typeof DiagnosticsContract
> {}
