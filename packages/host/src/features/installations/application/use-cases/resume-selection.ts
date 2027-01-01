import { Effect } from "effect"
import type { InstallationSlot } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

export const resumeSelection = (records: SelectionRecords, seen: InstallationSlot) => Effect.gen(function* () {
  const current = yield* observeSelection(records, seen.key)
  if (current.condition !== seen.condition) {return yield* records.failures.revision(seen.key.plugin)}
  if (current.pending === undefined || current.pending.owner === records.owner) {return current}
  return yield* writeSelection(records, { ...current, pending: { ...current.pending, owner: records.owner } })
})
