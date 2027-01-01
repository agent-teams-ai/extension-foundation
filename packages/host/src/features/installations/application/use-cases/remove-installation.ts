import { Effect } from "effect"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

/** Conditional owner removal returns without waiting for orphan collection. */
export function removeInstallation(
  records: SelectionRecords,
  key: PluginKey,
  revision: number,
): Effect.Effect<void, StorageFailure | RevisionFailure> {
  return Effect.gen(function* () {
    const slot = yield* observeSelection(records, key)
    if (slot.installation === undefined || slot.revision !== revision || slot.pending !== undefined) {
      return yield* records.failures.revision(key.plugin)
    }
    const { installation: _removed, ...vacant } = slot
    records.custody?.requestCollection(key.area)
    yield* writeSelection(records, { ...vacant, basis: records.fresh() }).pipe(
      Effect.ensuring(Effect.sync(() => records.custody?.requestCollection(key.area))),
    )
  })
}
