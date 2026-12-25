import { Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import { parseChoices } from "../../domain/records.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { Choices } from "../ports/installation.ts"
import { readParsed } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function readChoices(records: Records, area: string): Effect.Effect<Choices, StorageFailure> {
  const at = { kind: "choices", key: recordKey(area) } as const
  return Effect.map(readParsed(records, at, parseChoices), (stored) =>
    stored === undefined ? { revision: 0, picked: {}, order: {} } : { ...stored.parsed, revision: stored.revision },
  )
}
