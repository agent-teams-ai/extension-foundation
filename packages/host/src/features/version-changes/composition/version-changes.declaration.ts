import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PluginFilesContract, StateSetsContract, VersionChangesContract } from "./version-changes.contracts.ts"

export const versionChangesDeclaration = declareModule({
  moduleId: "extension-foundation/host/version-changes",
  implementationId: "extension-foundation/host/version-changes/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [VersionChangesContract.provide()],
  slots: [StateSetsContract.slot("state-sets", required()), PluginFilesContract.slot("files", required())],
})
