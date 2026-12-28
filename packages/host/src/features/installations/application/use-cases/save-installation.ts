import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { Installation } from "../ports/installation.ts"
import { observeSelection, writeSelection } from "../records/selection.ts"
import type { SelectionRecords } from "../records/selection.ts"

/** Ordinary saves change policy, never selection or durable operation custody. */
export function saveInstallation(records: SelectionRecords, installation: Installation) {
  const value = jsonCopy({ ...installation, revision: undefined })
  return Effect.gen(function* () {
    const checked = parseInstallation(value)
    if (checked === undefined) {return yield* records.failures.storage(new Error("invalid installation"))}
    const slot = yield* observeSelection(records, checked.key)
    const current = slot.installation
    if (current === undefined || current.revision !== installation.revision || current.installationId !== checked.installationId) {
      return yield* records.failures.revision(checked.key.plugin)
    }
    const saved = yield* writeSelection(records, {
      ...slot, basis: records.fresh(), installation: { ...current, enabled: checked.enabled, runsAs: checked.runsAs },
    })
    return saved.installation!
  })
}
