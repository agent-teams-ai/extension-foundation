import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { InstanceFactoryContract, PluginFilesContract } from "../features/plugin-instance/composition/plugin-instance.contracts.ts"

export const instanceFactoryDeclaration = declareModule({
  moduleId: "extension-foundation/host/instance-factory",
  implementationId: "extension-foundation/host/instance-factory/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [InstanceFactoryContract.provide()],
  slots: [PluginFilesContract.slot("files", required())],
})
