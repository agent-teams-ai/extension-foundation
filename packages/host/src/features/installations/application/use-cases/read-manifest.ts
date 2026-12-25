import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import { parseManifest } from "../../domain/records.ts"
import type { MissingFailure, StorageFailure } from "../ports/failures.ts"
import { readParsed } from "../records/access.ts"
import type { Records } from "../records/access.ts"

export function readManifest(
  records: Records,
  area: string,
  digest: string,
): Effect.Effect<Manifest, StorageFailure | MissingFailure> {
  const at = { kind: "manifest", key: recordKey(area, digest) } as const
  return Effect.flatMap(readParsed(records, at, parseManifest), (stored) =>
    stored === undefined ? Effect.fail(records.failures.missing(digest)) : Effect.succeed(stored.parsed),
  )
}
