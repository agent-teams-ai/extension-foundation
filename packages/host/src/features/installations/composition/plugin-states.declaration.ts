import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PluginStatesContract, PluginStorageContract } from "./installations.contracts.ts"

export const pluginStatesDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-states",
  implementationId: "extension-foundation/host/plugin-states/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginStatesContract.provide()],
  slots: [PluginStorageContract.slot("storage", required())],
})
