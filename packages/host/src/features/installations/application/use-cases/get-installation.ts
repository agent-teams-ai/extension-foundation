import { Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { Installation, PluginKey } from "../ports/installation.ts"
import { readParsed } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function getInstallation(
  records: Records,
  key: PluginKey,
): Effect.Effect<Installation | undefined, StorageFailure> {
  const at = { kind: "installation", key: recordKey(key.area, key.plugin) } as const
  return Effect.map(readParsed(records, at, parseInstallation), (stored) =>
    stored === undefined ? undefined : { ...stored.parsed, revision: stored.revision },
  )
}
