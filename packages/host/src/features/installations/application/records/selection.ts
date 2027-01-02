import { slotValue } from "./selection-value.ts"
import { terminalFits } from "./terminal-selection.ts"
import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation } from "../../domain/records.ts"
import { jsonBytes, parseVacant, selectionLimits } from "../../domain/selection-record.ts"
import type { InstallationSlot, PluginKey } from "../ports/installation.ts"
import type { ConditionalRecord } from "../ports/storage.ts"
import { corruptRecord } from "./access.ts"
import type { Records } from "./access.ts"

export interface SelectionRecords extends Records {
  readonly custody?: import("../ports/custody.ts").InstallationCustody
  readonly owner: string; readonly fresh: () => string; readonly payload: (value: unknown) => string
  readonly blocked: (reason: "pending" | "capacity", operations: readonly string[]) =>
    import("effect").Cause.YieldableError & { readonly _tag: "SelectionBlocked"; readonly reason: "pending" | "capacity"; readonly operations: readonly string[] }
}

export const selectedValue = (value: import("../../domain/records.ts").InstallationRecord, revision: number) => {
  const { cleanup: _cleanup, ...installation } = value
  return { ...installation, revision }
}

export const selectionSlot = (records: Records, stored: ConditionalRecord) => {
  const active = parseInstallation(stored.value)
  const vacant = active === undefined ? parseVacant(stored.value) : undefined
  const parsed = active ?? vacant
  if (parsed === undefined || stored.condition.length === 0 || stored.condition.length > 128 || jsonBytes(stored.value) > selectionLimits.slotBytes) {
    return Effect.fail(corruptRecord(records, "installation", stored.key))
  }
  const slot: InstallationSlot = {
    domainId: parsed.domainId, generationSequence: parsed.generationSequence, key: parsed.key, revision: stored.revision, condition: stored.condition, basis: parsed.basis,
    ...(active === undefined ? {} : { installation: selectedValue(active, stored.revision) }),
    ...(parsed.cleanup === undefined ? {} : { cleanup: parsed.cleanup }),
    ...(parsed.pending === undefined ? {} : { pending: parsed.pending }), receipts: parsed.receipts ?? [],
  }
  return Effect.succeed(slot)
}

export const observeSelection = (records: SelectionRecords, key: PluginKey) => Effect.gen(function* () {
  const at = recordKey(key.area, key.plugin)
  const vacant = jsonCopy({ key, vacant: true, basis: records.fresh(), domainId: records.fresh(), generationSequence: 0 })
  const stored = yield* Effect.tryPromise({
    try: () => records.storage.installationSlots.observe(at, records.owner, vacant), catch: records.failures.storage,
  })
  return yield* selectionSlot(records, stored)
})

export const writeSelection = <E = never, R = never>(records: SelectionRecords, slot: InstallationSlot, admission?: Effect.Effect<void, E, R>) => Effect.gen(function* () {
  const key = recordKey(slot.key.area, slot.key.plugin)
  const value = slotValue(slot)
  if (slot.pending !== undefined && !terminalFits(slot, slot.pending)) {
    return yield* records.failures.revision(slot.key.plugin)
  }
  yield* selectionSlot(records, { key, value, revision: slot.revision, condition: slot.condition })
  if (admission !== undefined) {yield* admission}
  const saved = yield* Effect.tryPromise({
    try: () => records.storage.installationSlots.compare({ key, owner: records.owner, condition: slot.condition, value }),
    catch: records.failures.storage,
  })
  if (!saved.saved) {return yield* records.failures.revision(slot.key.plugin)}
  return yield* selectionSlot(records, { key, value, revision: saved.revision, condition: saved.condition })
})
