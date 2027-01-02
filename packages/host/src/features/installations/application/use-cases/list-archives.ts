import { Effect } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { corruptRecord, listRecords } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export const listArchives = (records: Records, area: string) => Effect.gen(function* () {
  const stored = yield* listRecords(records, "archive", prefixRange(recordKey(area)))
  return yield* Effect.forEach(stored, one => Effect.gen(function* () {
    const parsed = parseArchive(one.value)
    if (parsed === undefined) {return yield* corruptRecord(records, "archive", one.key)}
    return { ...parsed, revision: one.revision }
  }))
})
