import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { InstallationsContract, PluginStorageContract } from "./installations.contracts.ts"

export const installationsDeclaration = declareModule({
  moduleId: "extension-foundation/host/installations",
  implementationId: "extension-foundation/host/installations/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [InstallationsContract.provide()],
  slots: [PluginStorageContract.slot("storage", required())],
})
