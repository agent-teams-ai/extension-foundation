import type { Installation, PendingSwitch, SwitchReceipt } from "../ports/installation.ts"
import { jsonCopy } from "../../domain/json.ts"
import { sameSelectionFact } from "../../domain/selection-record.ts"
import { committedReceipt } from "./terminal-selection.ts"

export const matchesCompletion = (pending: PendingSwitch, result: { readonly receipt: SwitchReceipt; readonly installation?: Installation }): boolean => {
  const { receipt } = result
  return !(!sameSelectionFact(pending.request, receipt.request) || !sameSelectionFact(pending.binding, receipt.binding) ||
    pending.installationId !== receipt.installationId || pending.payload !== receipt.payload || (receipt.status === "committed"
      ? !sameSelectionFact(receipt, committedReceipt(pending)) || !sameSelectionFact(
          result.installation === undefined ? undefined : jsonCopy({ ...result.installation, revision: undefined, pending: undefined, receipts: undefined, generationSequence: undefined }), pending.selection)
      : result.installation !== undefined))
}
