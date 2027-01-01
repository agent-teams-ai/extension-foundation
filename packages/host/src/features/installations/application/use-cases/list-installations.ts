import { selectedValue } from "../records/selection.ts"
import { Effect } from "effect"
import { keyParts, prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseVacant } from "../../domain/selection-record.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { Installation } from "../ports/installation.ts"
import { listRecords } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function listInstallations(
  records: Records,
  area: string,
): Effect.Effect<{ readonly items: readonly Installation[]; readonly broken: readonly string[] }, StorageFailure> {
  return Effect.map(listRecords(records, "installation", prefixRange(recordKey(area))), (stored) => {
    const items: Installation[] = []
    const broken: string[] = []
    for (const record of stored) {
      const parsed = parseInstallation(record.value)
      if (parsed === undefined && parseVacant(record.value) !== undefined) {continue}
      if (parsed === undefined) {
        broken.push(keyParts(record.key).at(1) ?? record.key)
      } else {
        items.push(selectedValue(parsed, record.revision))
      }
    }
    return { items, broken }
  })
}
