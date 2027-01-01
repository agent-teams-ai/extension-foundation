import { archiveDeletionCause } from "../records/archive-write.ts"
import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { parseArchive } from "../../domain/archive-record.ts"
import type { ArchiveRecord } from "../../domain/archive-record.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import { readRecord, saveRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"
import { getArchive } from "./get-archive.ts"

export const putArchive = (records: Records, value: ArchiveRecord & { readonly revision: number }, expected: number | undefined) =>
  Effect.gen(function* () {
    const parsed = parseArchive(jsonCopy({ ...value, revision: undefined }))
    if (parsed === undefined) {return yield* records.failures.storage({ code: "archive-invalid" })}
    const at = recordKey(parsed.key.area, parsed.key.plugin)
    const current = yield* getArchive(records, parsed.key)
    const installed = yield* readRecord(records, "installation", at)
    const owner = installed === undefined ? undefined : parseInstallation(installed.value)
    if (parsed.deleting !== undefined || current?.deleting !== undefined) {return yield* records.failures.storage(archiveDeletionCause(parsed, current))}
    if (current?.revision !== expected || (current === undefined ? owner?.installationId !== parsed.installationId :
      current.installationId !== parsed.installationId || current.removedAt !== parsed.removedAt || current.expiresAt !== parsed.expiresAt ||
      current.data !== parsed.data || current.digest !== parsed.digest)) {return yield* records.failures.revision(parsed.key.plugin)}
    const saved = yield* saveRecord(records, { kind: "archive", key: at, value: jsonCopy(parsed), expected: expected ?? "absent" })
    if (!saved.saved) {return yield* records.failures.revision(parsed.key.plugin)}
  })
