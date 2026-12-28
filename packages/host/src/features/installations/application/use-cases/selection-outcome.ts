import { Clock, Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import { parseVacant } from "../../domain/selection-record.ts"
import type { PluginKey } from "../ports/installation.ts"
import { readParsed } from "../records/access.ts"
import type { Records } from "../records/access.ts"

/** Passive status reads never materialize a vacant slot or create a reservation. */
export const selectionOutcome = (records: Records, key: PluginKey, operation: string) => Effect.gen(function* () {
  const found = yield* readParsed(records, { kind: "installation", key: recordKey(key.area, key.plugin) },
    value => parseInstallation(value) ?? parseVacant(value))
  if (found === undefined) {return void 0}
  const value = found.parsed
  if (value.pending?.binding.operation === operation) {return value.pending}
  const now = yield* Clock.currentTimeMillis
  return value.receipts?.find(one => one.binding.operation === operation && one.binding.expiresAt > now)
})
