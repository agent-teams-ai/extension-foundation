import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  DiagnosticsContract,
  HistoryContract,
  InstallationsContract,
  PluginHistoryContract,
} from "./history.contracts.ts"

export const historyDeclaration = declareModule({
  moduleId: "extension-foundation/host/history",
  implementationId: "extension-foundation/host/history/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [HistoryContract.provide()],
  slots: [
    PluginHistoryContract.slot("plugin-history", required()),
    InstallationsContract.slot("installations", required()),
    DiagnosticsContract.slot("diagnostics", required()),
  ],
})
