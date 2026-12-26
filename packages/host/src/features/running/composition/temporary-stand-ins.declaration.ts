import { declareModule } from "@get-modular/assembly"
import { HistoryContract, RightsContract } from "./running.contracts.ts"

// TEMPORARY stand-ins until the Host takes rights and history; the card that wires them removes these files.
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
