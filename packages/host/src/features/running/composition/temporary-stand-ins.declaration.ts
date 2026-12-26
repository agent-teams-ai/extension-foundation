import { declareModule } from "@get-modular/assembly"
import { PluginHistoryContract } from "../../history/composition/history.contracts.ts"
import { RightsContract } from "./running.contracts.ts"

// TEMPORARY stand-ins until the Host takes rights and the history lines from the application; the card that wires
// them removes these files.
const owner = { authority: "extension-foundation", path: ["host"] }

export const standInRightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/stand-in",
  owner,
  provides: [RightsContract.provide()],
  slots: [],
})
export const standInPluginHistoryDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-history",
  implementationId: "extension-foundation/host/plugin-history/stand-in",
  owner,
  provides: [PluginHistoryContract.provide()],
  slots: [],
})
