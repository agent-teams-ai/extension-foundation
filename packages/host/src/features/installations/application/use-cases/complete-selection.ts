import { matchesCompletion } from "../records/completion-match.ts"
import { rejectedCleanup } from "../records/rejected-cleanup.ts"
import type { Admission } from "../ports/admission.ts"
import { admissionFacts } from "../records/selection-admission.ts"
import { Effect } from "effect"
import { sameSelectionFact } from "../../domain/selection-record.ts"
import type { Installation, InstallationSlot, SwitchReceipt } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

/** One conditional write selects the complete installation and its exact historical outcome. */
export const completeSelection = <E = never, R = never>(records: SelectionRecords, observed: InstallationSlot, input: {
  readonly receipt: SwitchReceipt; readonly installation?: Installation
}, admit?: Admission<E, R>) => Effect.gen(function* () {
  const { seen, result } = yield* Effect.try({ try: () => structuredClone({ seen: observed, result: input }), catch: records.failures.storage })
  const current = yield* observeSelection(records, seen.key)
  const { receipt } = result
  const known = current.receipts.find(one => one.request.attemptId === receipt.request.attemptId)
  if (known !== undefined) {
    if (sameSelectionFact(known, receipt)) {return current}
    return yield* records.failures.revision(seen.key.plugin)
  }
  const pending = current.pending
  if (current.condition !== seen.condition || pending === undefined || pending.owner !== records.owner ||
    !matchesCompletion(pending, result)) {
    return yield* records.failures.revision(seen.key.plugin)
  }
  if (receipt.status === "committed" && current.basis !== pending.basis) {return yield* records.failures.revision(seen.key.plugin)}
  const installation = receipt.status === "rejected" ? current.installation : result.installation
  const basis = receipt.status === "rejected" ? current.basis : pending.successorBasis
  const cleanup = receipt.status === "rejected" ? yield* rejectedCleanup(records, current, pending) : current.cleanup
  const { installation: _selected, pending: _pending, cleanup: _cleanup, ...base } = current
  return yield* writeSelection(records, {
    ...base, basis, ...(cleanup === undefined ? {} : { cleanup }), ...(installation === undefined ? {} : { installation }), receipts: [...current.receipts, receipt],
  }, receipt.status === "committed" && admit !== undefined ? Effect.suspend(() => admit(admissionFacts(current.key, pending))) : undefined)
})
