import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import { jsonBytes, parseVacant, selectionLimits } from "../../domain/selection-record.ts"
import type { CleanupTarget, PluginKey } from "../ports/installation.ts"
import { corruptRecord, listRecords } from "../records/access.ts"
import type { Records } from "../records/access.ts"

/** Only durable provenance is discoverable. Physical legacy data is never inferred to be garbage. */
export const pendingStateCleanup = (records: Records, area: string) => Effect.gen(function* () {
  const rows = yield* listRecords(records, "installation", prefixRange(recordKey(area)))
  if (rows.length > 10_000) {return yield* records.failures.storage({ code: "cleanup-inventory-limit", target: area })}
  const found: Array<{ readonly key: PluginKey; readonly target: CleanupTarget }> = []
  let count = 0
  for (const row of rows) {
    const value = yield* Effect.try({ try: () => jsonCopy(row.value), catch: records.failures.storage })
    const parsed = parseInstallation(value) ?? parseVacant(value)
    if (parsed === undefined || parsed.key.area !== area || recordKey(parsed.key.area, parsed.key.plugin) !== row.key || jsonBytes(value) > selectionLimits.slotBytes) {
      return yield* corruptRecord(records, "installation", row.key)
    }
    for (const target of parsed.cleanup ?? []) {found.push(Object.freeze({ key: parsed.key, target }))}
    if (++count % 64 === 0) {yield* Effect.yieldNow}
  }
  return Object.freeze(found)
})
