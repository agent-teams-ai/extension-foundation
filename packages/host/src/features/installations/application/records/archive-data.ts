import { Effect } from "effect"
import type { Effect as EffectType } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { PluginKey } from "../ports/installation.ts"
import { corruptRecord, readRecord } from "./access.ts"
import type { Records } from "./access.ts"

/** Runs inside the key permit; deleting data can never become a new installation source. */
export const withArchiveData = <A, E, R>(records: Records, key: PluginKey, use: EffectType.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const at = recordKey(key.area, key.plugin)
    const stored = yield* readRecord(records, "archive", at)
    if (stored !== undefined) {
      const archive = parseArchive(stored.value)
      if (archive === undefined) {return yield* corruptRecord(records, "archive", at)}
      if (archive.deleting !== undefined) {return yield* records.failures.storage({
        code: "archive-deleting", target: key.plugin, installationId: archive.installationId, operation: archive.deleting.operation,
      })}
    }
    return yield* use
  })
