import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import { jsonBytes, parseVacant, selectionLimits } from "../../domain/selection-record.ts"
import type { PendingSwitch, PluginKey } from "../ports/installation.ts"
import { corruptRecord, listRecords } from "../records/access.ts"
import type { Records } from "../records/access.ts"

/** Discovery only: no vacancy materialization, writer claim, authority transfer or replay. */
export const pendingSelections = (records: Records, area: string) => Effect.gen(function* () {
  const rows = yield* listRecords(records, "installation", prefixRange(recordKey(area)))
  const found: Array<{ readonly key: PluginKey; readonly revision: number; readonly pending: PendingSwitch }> = []
  let processed = 0
  for (const row of rows) {
    const { key, revision } = row
    const value = yield* Effect.try({ try: () => jsonCopy(row.value), catch: records.failures.storage })
    const parsed = parseInstallation(value) ?? parseVacant(value)
    const sameKey = parsed === undefined ? false : yield* Effect.try({
      try: () => parsed.key.area === area && recordKey(parsed.key.area, parsed.key.plugin) === key,
      catch: () => corruptRecord(records, "installation", key),
    })
    if (parsed === undefined || !sameKey || jsonBytes(value) > selectionLimits.slotBytes) {
      return yield* corruptRecord(records, "installation", key)
    }
    if (parsed.pending !== undefined) {found.push(Object.freeze({ key: parsed.key, revision, pending: parsed.pending }))}
    if (++processed % 64 === 0) {yield* Effect.yieldNow}
  }
  return Object.freeze(found)
})
