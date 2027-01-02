import { cleanupRequest } from "../records/cleanup-request.ts"
import { Effect } from "effect"
import type { InstallationCustody } from "../ports/custody.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { sameSelectionFact } from "../../domain/selection-record.ts"
import { listRecords, readRecord } from "../records/access.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

/** Caller already holds key custody. No acknowledgment can precede actual state retirement. */
export const settleRejectedCleanup = (records: SelectionRecords): InstallationCustody["cleanupRejected"] => (inputKey, inputTarget, use) => Effect.gen(function* () {
  const { key, target } = cleanupRequest(inputKey, inputTarget)
  const stored = yield* readRecord(records, "installation", recordKey(key.area, key.plugin))
  if (stored === undefined) {return yield* records.failures.storage({ code: "cleanup-unavailable", target: key.plugin })}
  // Generic record reads prove presence only; the canonical observation supplies the actual CAS condition.
  const slot = yield* observeSelection(records, key)
  if (recordKey(slot.key.area, slot.key.plugin) !== stored.key) {return yield* records.failures.storage({ code: "cleanup-changed", target: key.plugin })}
  const found = slot.cleanup?.find(one => one.attemptId === target.attemptId)
  if (found === undefined) {return}
  if (!sameSelectionFact(found, target)) {return yield* records.failures.storage({ code: "cleanup-changed", target: key.plugin })}
  const canonical = cleanupRequest(slot.key, found)
  yield* use(canonical)
  if ((yield* listRecords(records, "state", prefixRange(recordKey(canonical.key.area, canonical.key.plugin, canonical.target.data)))).length !== 0) {return yield* records.failures.storage({ code: "cleanup-not-empty", target: key.plugin })}
  const { cleanup: _cleanup, ...rest } = slot
  const cleanup = slot.cleanup!.filter(one => one.attemptId !== canonical.target.attemptId)
  records.custody?.requestCollection(key.area)
  yield* writeSelection(records, { ...rest, ...(cleanup.length === 0 ? {} : { cleanup }) }).pipe(
    Effect.catchTag("RevisionChanged", error => Effect.fail(records.failures.storage(error))),
  )
})
