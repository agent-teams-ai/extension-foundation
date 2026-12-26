import { canonicalJson } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation, parseManifest } from "../../domain/records.ts"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { Installation } from "../ports/installation.ts"
import { readParsed, saveRecord } from "../records/access.ts"
import type { Records } from "../records/access.ts"

// A manifest never changes: the same content again is not an error, another content under its digest is.
const keepManifest = (records: Records, at: { readonly area: string; readonly digest: string }, manifest: Manifest) =>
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

export function createInstallation(
  records: Records,
  installation: Omit<Installation, "revision">,
  manifest: Manifest,
): Effect.Effect<Installation, StorageFailure | RevisionFailure> {
  const { key, version, digest, source, enabled, runsAs } = installation
  const record = { key, version, digest, source, enabled, runsAs }
  return Effect.gen(function* () {
    // Each input is read once. The copy that was checked is what gets written, and the keys come from it too.
    // What could not be read back is not written: it would leave a plugin that cannot be removed.
    const value = jsonCopy(record)
    const checked = parseInstallation(value)
    const kept = parseManifest(jsonCopy(manifest))
    if (checked === undefined || kept === undefined) {
      return yield* records.failures.storage(new Error("invalid installation"))
    }
    const { area, plugin } = checked.key
    // Both keys are made before the first write: a part that cannot be a key must not leave a manifest behind.
    const at = yield* Effect.try({
      try: () => recordKey(area, plugin),
      catch: records.failures.storage,
    })
    yield* keepManifest(records, { area, digest: checked.digest }, kept)
    const written = yield* saveRecord(records, {
      kind: "installation",
      key: at,
      value,
      expected: "absent",
    })
    if (!written.saved) {
      return yield* records.failures.revision(plugin)
    }
    return { ...checked, revision: written.revision }
  })
}
