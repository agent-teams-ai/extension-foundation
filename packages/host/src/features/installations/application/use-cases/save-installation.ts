import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { Installation } from "../ports/installation.ts"
import { readParsed, saveRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function saveInstallation(
  records: Records,
  installation: Installation,
): Effect.Effect<Installation, StorageFailure | RevisionFailure> {
  const { key, revision, version, digest, source, enabled, runsAs } = installation
  const record = { key, version, digest, source, enabled, runsAs }
  const at = { kind: "installation", key: recordKey(key.area, key.plugin) } as const
  return Effect.gen(function* () {
    const value = jsonCopy(record)
    if (parseInstallation(value) === undefined) {
      return yield* records.failures.storage(new Error(`invalid installation of ${key.plugin}`))
    }
    // Reading first refuses to overwrite a corrupt record.
    yield* readParsed(records, at, parseInstallation)
    const written = yield* saveRecord(records, {
      ...at,
      value,
      expected: revision,
    })
    if (!written.saved) {
      return yield* records.failures.revision(key.plugin)
    }
    return { ...record, revision: written.revision }
  })
}
