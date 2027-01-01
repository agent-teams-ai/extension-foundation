import { Effect } from "effect"
import { authorizeSave, checkAdmission } from "../records/admission.ts"
import { copiedRecord, sameCopy } from "../records/reuse-plan.ts"
import type { Transfer, TransferWitness } from "../records/reuse-plan.ts"
import { keyOf, listPlugin, writeRecord } from "../records/records.ts"
import type { Sources } from "../records/records.ts"
import type { PluginKey } from "../ports/neighbours.ts"

const reuseBasis = (sources: Sources, key: PluginKey, transfer: Transfer) => Effect.gen(function* () {
  const refuse = (problem: string) => Effect.fail(sources.failures.value(key.plugin, [problem]))
  const slot = yield* sources.installations.observe(key)
  const pending = slot.pending
  const archive = yield* sources.archive.get(key)
  if (slot.installation !== undefined || pending?.binding.action !== "install" || pending.binding.operation !== transfer.operation ||
    pending.installationId !== transfer.target || pending.selection?.installationId !== transfer.target || pending.stageClaimed !== true ||
    archive === undefined || archive.deleting !== undefined || archive.installationId !== transfer.source.id ||
    archive.revision !== transfer.source.revision || transfer.source.id === transfer.target) {return yield* refuse("settings reuse witness changed")}
  const declared = (yield* sources.installations.manifest(key.area, pending.selection.digest).pipe(Effect.mapError(sources.failures.storage))).settings
  return { pending, archive, declared }
})

/** Runs inside the existing installation owner's change scope. The source is never mutated. */
export const reuseSettings = (sources: Sources, key: PluginKey, transfer: Transfer,
  authorize: (facts: TransferWitness) => Promise<boolean>) => Effect.gen(function* () {
  const refuse = (problem: string) => Effect.fail(sources.failures.value(key.plugin, [problem]))
  const { pending, archive, declared } = yield* reuseBasis(sources, key, transfer)
  const source = yield* listPlugin(sources, { ...key, installationId: transfer.source.id })
  const target = yield* listPlugin(sources, { ...key, installationId: transfer.target })
  const planned = new Map<string, NonNullable<ReturnType<typeof copiedRecord>>>()
  for (const row of source) {
    const record = copiedRecord(row, transfer, declared)
    if (record === undefined) {return yield* refuse("settings reuse incompatible or cleanup pending")}
    const parts = row.key.split("/")
    const owner = decodeURIComponent(parts.at(-2)!)
    planned.set(keyOf({ ...key, installationId: transfer.target }, owner), record)
  }
  for (const row of target) {
    const wanted = planned.get(row.key)
    if (wanted === undefined || !sameCopy(row.record, wanted)) {return yield* refuse("settings reuse target changed")}
  }
  const witness: TransferWitness = { binding: { operation: pending.binding.operation, choice: pending.binding.choice },
    source: { id: archive.installationId, revision: archive.revision, digest: archive.digest, data: archive.data }, target: transfer.target }
  const admitted = yield* authorizeSave({ ...sources, authorize: () => authorize(witness) }, key.plugin)
  for (const [at, record] of planned) {
    if (target.some((row) => row.key === at)) {continue}
    yield* checkAdmission(admitted)
    const saved = yield* writeRecord(sources, { key: at, revision: "absent", record })
    if (!saved.saved) {return yield* refuse("settings reuse target changed")}
  }
}).pipe(Effect.uninterruptible)
