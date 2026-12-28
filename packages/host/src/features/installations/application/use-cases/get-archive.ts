import { Effect } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { PluginKey } from "../ports/installation.ts"
import { corruptRecord, readRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export const getArchive = (records: Records, key: PluginKey) => Effect.gen(function* () {
  const at = recordKey(key.area, key.plugin)
  const stored = yield* readRecord(records, "archive", at)
  if (stored === undefined) {return void 0}
  const parsed = parseArchive(stored.value)
  if (parsed === undefined) {return yield* corruptRecord(records, "archive", at)}
  return { ...parsed, revision: stored.revision }
})
