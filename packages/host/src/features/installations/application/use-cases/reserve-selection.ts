import { validateReservation } from "../records/reservation-guards.ts"
import type { Admission } from "../ports/admission.ts"
import { admissionFacts } from "../records/selection-admission.ts"
import { Clock, Effect } from "effect"
import { terminalFits } from "../records/terminal-selection.ts"
import { sameSelectionFact, selectionLimits } from "../../domain/selection-record.ts"
import type { InstallationSlot, PendingDraft } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

export const reserveSelection = <E = never, R = never>(records: SelectionRecords, observed: InstallationSlot, input: PendingDraft, admit?: Admission<E, R>) =>
  Effect.gen(function* () {
    const { seen, draft } = yield* Effect.try({ try: () => structuredClone({ seen: observed, draft: input }), catch: records.failures.storage })
    const payload = records.payload(draft)
    const now = yield* Clock.currentTimeMillis
    const current = yield* observeSelection(records, seen.key)
    const original = current.pending?.binding.operation === draft.binding.operation ? current.pending : current.receipts.find(one => one.binding.operation === draft.binding.operation)
    if (original !== undefined && original.binding.operation === draft.binding.operation) {
      const binding = { ...original.binding, acceptedAt: undefined, expiresAt: undefined }
      if (sameSelectionFact(binding, { ...draft.binding }) && sameSelectionFact(original.request, draft.request) && original.installationId === draft.installationId && original.payload === payload) {return current}
      return yield* records.failures.revision(seen.key.plugin)
    }
    yield* validateReservation(records, seen, current, draft)
    const proposal = draft.selection
    const receipts = current.receipts.filter(one => one.binding.expiresAt > now)
    const successorBasis = records.fresh()
    const pending = { ...draft, payload, successorBasis, ...(proposal === undefined ? {} : { selection: { ...proposal, basis: successorBasis } }), owner: records.owner, binding: { ...draft.binding, acceptedAt: now, expiresAt: now + selectionLimits.replayMs } }
    const next = { ...current, generationSequence: current.generationSequence + 1, receipts, pending }
    if (receipts.length + 1 > selectionLimits.outcomes || !terminalFits(next, pending)) {
      return yield* records.blocked("capacity", receipts.map(one => one.binding.operation))
    }
    return yield* writeSelection(records, next, admit === undefined ? undefined : Effect.suspend(() => admit(admissionFacts(current.key, pending))))
  })
