import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { InstallationCustodyContract, PluginStatesContract, PluginStorageContract, StateSetsContract } from "./installations.contracts.ts"

export const pluginStatesDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-states",
  implementationId: "extension-foundation/host/plugin-states/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginStatesContract.provide(), StateSetsContract.provide()],
  slots: [PluginStorageContract.slot("storage", required()), InstallationCustodyContract.slot("custody", required())],
})
