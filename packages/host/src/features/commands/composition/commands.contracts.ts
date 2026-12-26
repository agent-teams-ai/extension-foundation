import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import { ActionsContract } from "../../actions/composition/actions.contracts.ts"
import { CallsContract } from "../../calls/composition/calls.contracts.ts"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { InstallationsContract, PluginStatesContract } from "../../installations/composition/installations.contracts.ts"
import { PackagesContract } from "../../packages/composition/packages.contracts.ts"
import { PluginFilesContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import { RelationGraphContract } from "../../relation-graph/composition/relation-graph.contracts.ts"
import { RunningContract } from "../../running/composition/running.contracts.ts"
import type { Commands } from "../contracts/commands.ts"

/** The slots of `commands`. */
export {
  ActionsContract,
  CallsContract,
  CapabilitiesContract,
  DiagnosticsContract,
  InstallationsContract,
  PackagesContract,
  PluginFilesContract,
  PluginStatesContract,
  RelationGraphContract,
  RunningContract,
}

export const CommandsContract = defineContract<Commands>()({ id: "extension-foundation/host/commands", revision: 1 })

export interface CommandsPorts extends CapabilitiesOf<
  | typeof CommandsContract
  | typeof InstallationsContract
  | typeof PluginStatesContract
  | typeof RunningContract
  | typeof ActionsContract
  | typeof CallsContract
  | typeof RelationGraphContract
  | typeof PackagesContract
  | typeof DiagnosticsContract
  | typeof PluginFilesContract
  | typeof CapabilitiesContract
> {}
