import { nextGenerationId } from "../../domain/generation.ts"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation, parseManifest } from "../../domain/records.ts"
import type { RevisionFailure, StorageFailure } from "../ports/failures.ts"
import type { Installation } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"
import { keepManifest } from "../records/keep-manifest.ts"

export function createInstallation(
  records: SelectionRecords,
  installation: Pick<Installation, "key" | "version" | "digest" | "source" | "enabled" | "runsAs">,
  manifest: Manifest,
): Effect.Effect<Installation, StorageFailure | RevisionFailure> {
  const { key, version, digest, source, enabled, runsAs } = installation
  return Effect.gen(function* () {
    const record = {
      key, version, digest, source, enabled, runsAs,
      domainId: "unissued", generationSequence: 0, installationId: records.fresh(), generationId: records.fresh(), headRevision: records.fresh(),
      data: records.fresh(), basis: records.fresh(), generation: 1,
    }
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
    yield* Effect.try({
      try: () => recordKey(area, plugin),
      catch: records.failures.storage,
    })
    yield* keepManifest(records, { area, digest: checked.digest }, kept)
    const slot = yield* observeSelection(records, checked.key)
    if (slot.installation !== undefined || slot.pending !== undefined) {return yield* records.failures.revision(plugin)}
    const generationId = nextGenerationId(slot)
    if (generationId === undefined) {return yield* records.failures.revision(plugin)}
    const generationSequence = slot.generationSequence + 1
    const saved = yield* writeSelection(records, {
      ...slot, generationSequence, basis: checked.basis, installation: { ...checked, domainId: slot.domainId, generationSequence, generationId, revision: slot.revision },
    })
    return saved.installation!
  })
}
