import { canonicalJson } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseManifest } from "../../domain/records.ts"
import { readParsed, saveRecord } from "./access.ts"
import type { Records } from "./access.ts"

// A manifest never changes: the same content again is not an error, another content under its digest is.
export const keepManifest = (records: Records, at: { readonly area: string; readonly digest: string }, manifest: Manifest) =>
  Effect.gen(function* () {
    const key = recordKey(at.area, at.digest)
    const value = jsonCopy(manifest)
    const written = yield* saveRecord(records, {
      kind: "manifest",
      key,
      value,
      expected: "absent",
    })
    if (written.saved) {
      return
    }
    const existing = yield* readParsed(records, { kind: "manifest", key }, parseManifest)
    if (existing === undefined || canonicalJson(existing.value) !== canonicalJson(value)) {
      return yield* records.failures.revision(at.digest)
    }
  })
