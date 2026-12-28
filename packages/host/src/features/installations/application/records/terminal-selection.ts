import type { InstallationSlot, PendingSwitch, SwitchReceipt } from "../ports/installation.ts"
import { jsonBytes, selectionLimits } from "../../domain/selection-record.ts"
import { recordKey } from "../../domain/record-key.ts"
import { slotValue } from "./selection-value.ts"

export const committedReceipt = (pending: PendingSwitch): SwitchReceipt => ({
  status: "committed", payload: pending.payload, binding: pending.binding, installationId: pending.installationId, request: pending.request,
  ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }),
  ...(pending.selection === undefined ? {} : { head: { generationId: pending.selection.generationId, revision: pending.selection.headRevision } }),
})

export const cleanupTarget = (pending: PendingSwitch) => pending.selection === undefined ? undefined : {
  attemptId: pending.request.attemptId, installationId: pending.installationId, data: pending.selection.data, digest: pending.selection.digest,
}

/** Both outcomes are projected with their complete canonical slot envelope before acceptance. */
export const terminalFits = (slot: InstallationSlot, pending: PendingSwitch): boolean => {
  const { installation: source, pending: _pending, ...base } = slot
  const commit = {
    ...base, basis: pending.successorBasis,
    ...(pending.selection === undefined ? {} : { installation: { ...pending.selection, generationSequence: slot.generationSequence, revision: slot.revision } }),
    receipts: [...slot.receipts, committedReceipt(pending)],
  }
  const rejection: SwitchReceipt = {
    status: "rejected", payload: pending.payload, request: pending.request, binding: pending.binding, installationId: pending.installationId,
    ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }),
    // JSON escaping has a maximum of six bytes per UTF-16 code unit.
    reason: "\u0000".repeat(1024),
  }
  const staged = { ...slot, pending: { ...pending, stageClaimed: true as const } }
  const worstBasis = "\u0000".repeat(1024)
  const policy = source === undefined ? {} : { installation: { ...source, enabled: false } }
  const target = cleanupTarget(pending)
  const cleanup = [...(slot.cleanup ?? []), ...(target === undefined ? [] : [target])]
  if (cleanup.length > 1000) {return false}
  const reject = { ...base, cleanup, basis: worstBasis, ...policy, receipts: [...slot.receipts, rejection] }
  return [slotValue({ ...staged, basis: worstBasis, ...policy }), slotValue(commit), slotValue(reject)].every(value => jsonBytes({ key: recordKey(slot.key.area, slot.key.plugin), revision: Number.MAX_SAFE_INTEGER, condition: "\u0000".repeat(128), writer: pending.owner, value }) <= selectionLimits.slotBytes)
}
