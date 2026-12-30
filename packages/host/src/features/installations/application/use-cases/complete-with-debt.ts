import type { Admission } from "../ports/admission.ts"
import { Effect } from "effect"
import type { InstallationCustody } from "../ports/custody.ts"
import { withArchiveData } from "../records/archive-data.ts"
import { slotDigests } from "../records/protected-sets.ts"
import { observeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"
import { completeSelection } from "./complete-selection.ts"

/** Called under key custody; collection never delays the publication answer. A lost reply retains collection debt without changing its receipt. */
export const completeWithDebt = (records: SelectionRecords, custody: InstallationCustody) =>
  <E = never, R = never>(seen: Parameters<typeof completeSelection>[1], result: Parameters<typeof completeSelection>[2], admit?: Admission<E, R>) => Effect.gen(function* () {
  const prior = yield* observeSelection(records, seen.key)
  let dirty = false
  if (prior.pending?.request.attemptId === result.receipt.request.attemptId) {
    const proposed = result.receipt.status === "rejected" ? prior.installation : result.installation
    const after = new Set([proposed, proposed?.previous, proposed?.later].filter(one => one !== undefined).map(one => one.digest))
    if ([...slotDigests(prior)].some(digest => !after.has(digest))) {dirty = true}
  }
  if (dirty) {custody.requestCollection(seen.key.area)}
  const known = prior.receipts.some(one => one.request.attemptId === result.receipt.request.attemptId)
  const complete = completeSelection(records, seen, result, admit)
  const publication = !known && result.receipt.status === "committed" && result.receipt.binding.action !== "remove"
    ? withArchiveData(records, seen.key, complete) : complete
  return yield* publication.pipe(Effect.ensuring(Effect.sync(() => {
    if (dirty) {custody.requestCollection(seen.key.area)}
  })))
})
