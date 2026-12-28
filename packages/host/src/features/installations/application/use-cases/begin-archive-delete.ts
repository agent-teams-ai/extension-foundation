import { requireArchiveVacancy } from "../records/archive-vacancy.ts"
import { Effect } from "effect"
import { parseArchive, parseDeleteIntent } from "../../domain/archive-record.ts"
import type { DeleteIntent } from "../../domain/archive-record.ts"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { PluginKey } from "../ports/installation.ts"
import { corruptRecord, readRecord, saveRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

/** Existing key custody excludes fresh installations and pending reuse before this CAS. */
export const beginArchiveDelete = (records: Records, key: PluginKey, input: {
  readonly installationId: string; readonly revision: number; readonly intent: DeleteIntent
}) => Effect.gen(function* () {
  const request = yield* Effect.try({ try: () => structuredClone(input), catch: records.failures.storage })
  const intent = yield* Effect.try({ try: () => parseDeleteIntent(jsonCopy(request.intent)), catch: records.failures.storage })
  if (intent === undefined) {return yield* records.failures.storage({ code: "archive-delete-invalid" })}
  const at = recordKey(key.area, key.plugin)
  const stored = yield* readRecord(records, "archive", at)
  if (stored === undefined) {return yield* records.failures.revision(key.plugin)}
  const current = parseArchive(stored.value)
  if (current === undefined) {return yield* corruptRecord(records, "archive", at)}
  yield* requireArchiveVacancy(records, key, at)
  if (current.installationId !== request.installationId) {return yield* records.failures.revision(key.plugin)}
  if (current.deleting !== undefined) {
    const old = current.deleting
    if (old.operation === intent.operation && old.at === intent.at && old.reason === intent.reason) {return { ...current, revision: stored.revision }}
    return yield* records.failures.revision(key.plugin)
  }
  if (stored.revision !== request.revision || (intent.reason === "expired" && (current.expiresAt === undefined || intent.at < current.expiresAt))) {
    return yield* records.failures.revision(key.plugin)
  }
  const value = jsonCopy({ ...current, deleting: intent })
  const saved = yield* saveRecord(records, { kind: "archive", key: at, value, expected: stored.revision })
  if (!saved.saved) {return yield* records.failures.revision(key.plugin)}
  return { ...current, deleting: intent, revision: saved.revision }
})
