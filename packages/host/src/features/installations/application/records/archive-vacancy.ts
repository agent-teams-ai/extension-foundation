import { Effect } from "effect"
import { parseInstallation } from "../../domain/records.ts"
import { parseVacant } from "../../domain/selection-record.ts"
import type { PluginKey } from "../ports/installation.ts"
import { corruptRecord, readRecord } from "./access.ts"
import type { Records } from "./access.ts"

export const requireArchiveVacancy = (records: Records, key: PluginKey, at: string) => Effect.gen(function* () {
  const selected = yield* readRecord(records, "installation", at)
  if (selected !== undefined) {
    const installation = parseInstallation(selected.value)
    const vacant = installation === undefined ? parseVacant(selected.value) : undefined
    if (installation === undefined && vacant === undefined) {return yield* corruptRecord(records, "installation", at)}
    if (installation !== undefined || vacant?.pending !== undefined) {return yield* records.failures.revision(key.plugin)}
  }
})
