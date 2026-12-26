import { declareModule } from "@get-modular/assembly"
import { HistoryContract, RightsContract } from "./running.contracts.ts"

// Stand-ins until the Host takes rights and history from the application; the card that wires them removes these.
const owner = { authority: "extension-foundation", path: ["host"] }

export const standInRightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/stand-in",
  owner,
  provides: [RightsContract.provide()],
  slots: [],
})
export const standInHistoryDeclaration = declareModule({
  moduleId: "extension-foundation/host/history",
  implementationId: "extension-foundation/host/history/stand-in",
  owner,
  provides: [HistoryContract.provide()],
  slots: [],
})
