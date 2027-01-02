import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { ArchiveContract, InstallationCustodyContract, InstallationSessionContract, InstallationsContract, PluginStorageContract } from "./installations.contracts.ts"

export const installationsDeclaration = declareModule({
  moduleId: "extension-foundation/host/installations",
  implementationId: "extension-foundation/host/installations/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [InstallationsContract.provide(), InstallationSessionContract.provide(), ArchiveContract.provide(), InstallationCustodyContract.provide()],
  slots: [PluginStorageContract.slot("storage", required())],
})
