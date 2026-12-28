import type { Admission } from "../ports/admission.ts"
import { Effect } from "effect"
import type { InstallationCustody } from "../ports/custody.ts"
import { withArchiveData } from "../records/archive-data.ts"
import { observeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"
import { reserveSelection } from "./reserve-selection.ts"

/** Existing outcomes remain replayable; only a new data admission competes with archive deletion. */
export const reserveWithArchive = (records: SelectionRecords, custody: InstallationCustody) =>
  <E = never, R = never>(seen: Parameters<typeof reserveSelection>[1], draft: Parameters<typeof reserveSelection>[2], admit?: Admission<E, R>) => Effect.gen(function* () {
  const current = yield* observeSelection(records, seen.key)
  const known = current.pending?.binding.operation === draft.binding.operation || current.receipts.some(one => one.binding.operation === draft.binding.operation)
  const reserve = reserveSelection(records, seen, draft, admit)
  if (known || draft.binding.action === "remove") {return yield* reserve}
  return yield* withArchiveData(records, seen.key, custody.manifests(seen.key.area, reserve))
})
