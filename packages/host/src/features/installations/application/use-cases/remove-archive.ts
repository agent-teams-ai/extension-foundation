import { Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import type { InstallationCustody } from "../ports/custody.ts"
import type { PluginKey } from "../ports/installation.ts"
import { removeRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"
import { getArchive } from "./get-archive.ts"

export const removeArchive = (records: Records, key: PluginKey, expected: { readonly installationId: string; readonly revision: number }, custody: InstallationCustody) =>
  Effect.gen(function* () {
    const current = yield* getArchive(records, key)
    if (current === undefined || current.installationId !== expected.installationId || current.revision !== expected.revision) {
      return yield* records.failures.revision(key.plugin)
    }
    custody.requestCollection(key.area)
    const removed = yield* removeRecord(records, "archive", { key: recordKey(key.area, key.plugin), revision: expected.revision }).pipe(
      Effect.ensuring(Effect.sync(() => { custody.requestCollection(key.area) })),
    )
    if (!removed) {return yield* records.failures.revision(key.plugin)}
  })
