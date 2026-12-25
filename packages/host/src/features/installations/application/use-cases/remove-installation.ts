import { Effect } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/installation.ts"
import { listRecords, readParsed, readRecord, removeRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

// A corrupt installation may refer to the manifest, so it keeps the manifest too.
const forgetManifest = (records: Records, area: string, digest: string) =>
  Effect.gen(function* () {
    const others = yield* listRecords(records, "installation", prefixRange(recordKey(area)))
    const referred = others.some((other) => {
      const parsed = parseInstallation(other.value)
      return parsed === undefined || parsed.digest === digest
    })
    if (referred) {
      return
    }
    const manifest = yield* readRecord(records, "manifest", recordKey(area, digest))
    if (manifest !== undefined) {
      yield* removeRecord(records, "manifest", manifest)
    }
  })

export function removeInstallation(
  records: Records,
  key: PluginKey,
  revision: number,
): Effect.Effect<void, StorageFailure | RevisionFailure> {
  const at = { kind: "installation", key: recordKey(key.area, key.plugin) } as const
  return Effect.gen(function* () {
    const stored = yield* readParsed(records, at, parseInstallation)
    if (stored === undefined || !(yield* removeRecord(records, "installation", { key: at.key, revision }))) {
      return yield* records.failures.revision(key.plugin)
    }
    yield* forgetManifest(records, key.area, stored.parsed.digest)
  })
}
