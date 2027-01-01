import { Effect } from "effect"
import type { PluginKey } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

/** Called inside the existing shared custody, before any target mutation. A lost acknowledgement cannot authorize replay. */
export const claimStage = (records: SelectionRecords, key: PluginKey, input: {
  readonly attemptId: string; readonly set: string; readonly digest: string
}) => Effect.gen(function* () {
  const request = yield* Effect.try({ try: () => structuredClone(input), catch: records.failures.storage })
  const slot = yield* observeSelection(records, key)
  const pending = slot.pending
  if (pending === undefined || pending.stageClaimed === true || pending.owner !== records.owner || pending.basis !== slot.basis ||
    pending.request.attemptId !== request.attemptId || pending.selection?.data !== request.set || pending.selection.digest !== request.digest ||
    pending.target?.data !== request.set || pending.target.digest !== request.digest) {
    return yield* records.failures.revision(key.plugin)
  }
  yield* writeSelection(records, { ...slot, pending: { ...pending, stageClaimed: true } })
})
