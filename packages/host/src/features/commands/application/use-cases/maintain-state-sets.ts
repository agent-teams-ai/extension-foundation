import { Effect, Result } from "effect"
import type { RetentionDebt } from "../ports/retention.ts"
import type { StateSets } from "../ports/updates.ts"

/** Only owner-created canonical cleanup obligations authorize destruction; unknown legacy data stays untouched. */
export const maintainStateSets = (sets: StateSets, area: string, previous: readonly RetentionDebt[]) => Effect.gen(function* () {
  const inventory = yield* Effect.result(sets.pendingCleanup(area))
  if (Result.isFailure(inventory)) {return [...previous.filter((debt) => debt.phase === "data" && debt.plugin !== undefined), { phase: "data", code: "storage-failed" } satisfies RetentionDebt]}
  const debts: RetentionDebt[] = []
  for (const { key, target } of inventory.success) {
    const cleaned = yield* Effect.result(sets.cleanupRejected(key, target))
    if (Result.isFailure(cleaned)) {debts.push({ plugin: key.plugin, installationId: target.installationId,
      set: target.data, phase: "data", code: "storage-failed" })}
  }
  return debts
})
