import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { NetworkAllowContract, NetworkContract, NetworkSendContract, PluginSettingsContract } from "./network.contracts.ts"

export const networkDeclaration = declareModule({
  moduleId: "extension-foundation/host/network",
  implementationId: "extension-foundation/host/network/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [NetworkContract.provide()],
  slots: [PluginSettingsContract.slot("settings", required()), NetworkAllowContract.slot("allow", required()), NetworkSendContract.slot("send", required())],
})
