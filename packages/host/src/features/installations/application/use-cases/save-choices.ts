import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseChoices } from "../../domain/records.ts"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { Choices } from "../ports/installation.ts"
import { readParsed, saveRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function saveChoices(
  records: Records,
  area: string,
  choices: Choices,
): Effect.Effect<Choices, StorageFailure | RevisionFailure> {
  const { revision, picked, order } = choices
  const at = { kind: "choices", key: recordKey(area) } as const
  return Effect.gen(function* () {
    yield* readParsed(records, at, parseChoices)
    const value = jsonCopy({ picked, order })
    const checked = parseChoices(value)
    if (checked === undefined) {
      return yield* records.failures.storage(new Error(`invalid choices of ${area}`))
    }
    const expected = revision === 0 ? "absent" : revision
    const written = yield* saveRecord(records, { ...at, value, expected })
    if (!written.saved) {
      return yield* records.failures.revision(area)
    }
    return { ...checked, revision: written.revision }
  })
}
