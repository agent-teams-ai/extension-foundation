import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  ActionsContract,
  CallsContract,
  CapabilitiesContract,
  CommandsContract,
  DiagnosticsContract,
  InstallationsContract,
  PackagesContract,
  PluginFilesContract,
  PluginStatesContract,
  RelationGraphContract,
  RunningContract,
} from "./commands.contracts.ts"

export const commandsDeclaration = declareModule({
  moduleId: "extension-foundation/host/commands",
  implementationId: "extension-foundation/host/commands/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [CommandsContract.provide()],
  slots: [
    InstallationsContract.slot("installations", required()),
    PluginStatesContract.slot("plugin-states", required()),
    RunningContract.slot("running", required()),
    ActionsContract.slot("actions", required()),
    CallsContract.slot("calls", required()),
    RelationGraphContract.slot("relation-graph", required()),
    PackagesContract.slot("packages", required()),
    DiagnosticsContract.slot("diagnostics", required()),
    PluginFilesContract.slot("files", required()),
    CapabilitiesContract.slot("capabilities", required()),
  ],
})
