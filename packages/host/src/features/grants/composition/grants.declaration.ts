import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { GrantsContract, PluginStorageContract } from "./grants.contracts.ts"

export const grantsDeclaration = declareModule({
  moduleId: "extension-foundation/host/grants",
  implementationId: "extension-foundation/host/grants/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [GrantsContract.provide()],
  slots: [PluginStorageContract.slot("storage", required())],
})
