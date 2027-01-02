import { selectionFactBytes } from "../records/selection-facts.ts"
import { canonicalJson } from "@extension-foundation/core"
import { Effect, Result } from "effect"
import { sameArchive, stale, debt, removalChoice } from "../records/retention.ts"
import type { DeletionIntent, RetainedArchive, RemovalIntent, RemovalProgress, RetentionPorts, RetentionSlot } from "../ports/retention.ts"
import { deleteArchived } from "./delete-archived.ts"

const removalMode = (mode: unknown): boolean => mode === "keep" || mode === "delete"
const validPolicy = (intent: RemovalIntent): boolean => {
  const expected = intent.archive
  return removalMode(intent.mode) && Number.isSafeInteger(expected.removedAt) && expected.removedAt >= 0 &&
    (expected.expiresAt === undefined || Number.isSafeInteger(expected.expiresAt)) &&
    (intent.mode === "keep" ? expected.expiresAt === undefined || expected.expiresAt > expected.removedAt : expected.expiresAt === expected.removedAt)
}
const sameRemovedData = (selected: NonNullable<RetentionSlot["installation"]>, expected: RetainedArchive) =>
  selected.digest === expected.digest && selected.version === expected.version &&
  selected.source === expected.source && selected.data === expected.data && selected.generation === expected.generation

const matches = (slot: RetentionSlot, intent: RemovalIntent): boolean => {
  const { installation: selected, pending } = slot
  const expected = intent.archive
  const accepted = intent.slot.pending
  return selected !== undefined && pending !== undefined && accepted !== undefined && pending.binding.action === "remove" && slot.basis === pending.basis && pending.owner === accepted.owner &&
    slot.domainId === intent.slot.domainId && canonicalJson({ ...slot.key }) === canonicalJson({ ...expected.key }) &&
    selectionFactBytes(pending.binding) === selectionFactBytes(accepted.binding) &&
    pending.request.attemptId === accepted.request.attemptId && pending.payload === accepted.payload &&
    selectionFactBytes(pending.request) === selectionFactBytes(accepted.request) && pending.binding.choice === intent.choice &&
    selected.installationId === expected.installationId && pending.installationId === expected.installationId && sameRemovedData(selected, expected) &&
    pending.request.expectedHead?.generationId === selected.generationId && pending.request.expectedHead.revision === selected.headRevision
}

const purgeAfterSelection = (ports: RetentionPorts, archive: RetainedArchive, intent: DeletionIntent) =>
  Effect.map(Effect.result(deleteArchived(ports, archive, intent)), result =>
    Result.isFailure(result) ? [debt(archive, "archive", result.failure)] : [])

const protectArchive = (ports: RetentionPorts, expected: RetainedArchive) => Effect.gen(function* () {
  let archive = yield* ports.archive.get(expected.key)
  if (archive === undefined) {
    if (expected.revision !== 0) {return yield* Effect.fail(stale(ports, expected))}
    yield* ports.authorize()
    yield* ports.archive.put(expected, void 0)
    archive = yield* ports.archive.get(expected.key)
  }
  if (archive === undefined || (expected.revision !== 0 && archive.revision !== expected.revision) || !sameArchive(archive, expected)) {return yield* Effect.fail(stale(ports, expected))}
  return archive
})

/** The caller supplies the authenticated accepted intent and holds its existing area permit. */
export const finishRemoval = (ports: RetentionPorts, request: RemovalIntent) => Effect.gen(function* () {
  const intent = yield* Effect.try({ try: () => structuredClone(request), catch: ports.failures.storage })
  const expected = intent.archive
  if (!validPolicy(intent)) {return yield* Effect.fail(stale(ports, expected))}
  if (intent.choice !== removalChoice(expected, intent.mode)) {return yield* Effect.fail(stale(ports, expected))}
  yield* ports.authorize()
  const accepted = intent.slot.pending
  if (accepted === undefined) {return yield* Effect.fail(stale(ports, expected))}
  let slot = yield* ports.selections.observe(expected.key)
  const known = slot.receipts.find(one => one.request.attemptId === accepted.request.attemptId && one.payload === accepted.payload)
  if (known?.status === "committed") {
    const retained = yield* ports.archive.get(expected.key)
    if (intent.mode === "delete" && retained !== undefined) {
      if (!sameArchive(retained, expected)) {return yield* Effect.fail(stale(ports, expected))}
      const debts = yield* purgeAfterSelection(ports, retained, retained.deleting ?? { operation: known.binding.operation, at: expected.removedAt, reason: "explicit" })
      return { selected: true, operation: known.binding.operation, debts } satisfies RemovalProgress
    }
    return { selected: true, operation: known.binding.operation, debts: [] } satisfies RemovalProgress
  }
  if (!matches(slot, intent)) {return yield* Effect.fail(stale(ports, expected))}
  const archive = yield* protectArchive(ports, expected)
  const operation = slot.pending!.binding.operation
  const report = yield* ports.retireWork(slot.installation!)
  if (!report.complete || !report.settled) {return { selected: false, operation, debts: [debt(archive, "retirement")] } satisfies RemovalProgress}
  yield* ports.authorize()
  yield* ports.questions.removeAll(expected.key)
  yield* ports.grants.removeAll(expected.key)
  yield* ports.settings.retire(expected.key, { installationId: expected.installationId, what: "secrets" })
  slot = yield* ports.selections.observe(expected.key)
  if (!matches(slot, intent)) {return yield* Effect.fail(stale(ports, expected))}
  const pending = slot.pending!
  yield* ports.authorize()
  yield* ports.selections.complete(slot, { receipt: {
    status: "committed", payload: pending.payload, binding: pending.binding, installationId: pending.installationId,
    request: pending.request, ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }),
  } })
  const debts = intent.mode === "delete"
    ? yield* purgeAfterSelection(ports, archive, { operation, at: expected.removedAt, reason: "explicit" }) : []
  return { selected: true, operation, debts } satisfies RemovalProgress
})
