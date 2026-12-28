import { snapshotMetadata } from "@extension-foundation/core"
import type { MetadataValue } from "@extension-foundation/core"
import { Effect, Exit, Fiber, Option } from "effect"
import type { CleanupReport } from "../contracts/host.ts"

const field = (value: object, key: string): unknown => {
  try {
    const property = Object.getOwnPropertyDescriptor(value, key)
    return property !== undefined && "value" in property ? property.value : undefined
  } catch { return undefined }
}
const label = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,159}$/.test(value)

/** Only Host diagnostic codes and identities cross this boundary; raw causes never do. */
const cleanupFact = (value: unknown) => {
  const fact: (readonly [string, MetadataValue])[] = [["kind", "cleanup-debt"]]
  if (typeof value === "object" && value !== null) {
    for (const key of ["kind", "code", "phase", "area", "plugin", "operation", "contribution"]) {
      const item = field(value, key)
      if (label(item)) {fact.push([key, item])}
    }
    for (const key of ["pending", "count"]) {
      const item = field(value, key)
      if (typeof item === "number" && Number.isSafeInteger(item) && item >= 0) {fact.push([key, item])}
    }
    const revision = field(value, "revision")
    if (revision === "absent" || (typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0)) {fact.push(["revision", revision])}
    const identity = field(value, "identity")
    if (typeof identity === "object" && identity !== null) {
      const names: (readonly [string, MetadataValue])[] = []
      for (const key of ["area", "plugin", "operation", "event", "eventId", "root"]) {
        const item = field(identity, key)
        if (label(item)) {names.push([key, item])}
      }
      fact.push(["identity", Object.fromEntries<MetadataValue>(names)])
    }
  }
  return snapshotMetadata(Object.fromEntries<MetadataValue>(fact))
}

/** Retain bounded, detached inert facts without exposing opaque cleanup failures. */
const safeCleanupReport = (report: CleanupReport): CleanupReport => {
  const debts = report.debts.slice(0, 64).map(cleanupFact)
  if (report.debts.length > 64) {debts.push(snapshotMetadata({ kind: "additional-cleanup-pending", count: report.debts.length - 64 }))}
  return Object.freeze({ complete: report.complete, settled: report.settled, debts: Object.freeze(debts) })
}

/** Public observers are bounded; native finalization joins this owner's actual task.
 * Dependency owners retain their own tasks through their native finalizers.
 */
export function closeCommandsIn(work: () => Effect.Effect<CleanupReport>) {
  let flight: Fiber.Fiber<CleanupReport> | undefined
  const actual = Effect.uninterruptible(Effect.gen(function* () {
    flight ??= yield* Effect.forkDetach(Effect.suspend(work).pipe(Effect.map(safeCleanupReport), Effect.uninterruptible))
    return flight
  }))
  const observed = (task: Fiber.Fiber<CleanupReport>, exit: Exit.Exit<CleanupReport>) => {
    if (flight === task && Exit.isSuccess(exit)) {
      const report = exit.value
      if (!report.settled) {flight = undefined}
    }
    return exit
  }
  const close = Effect.gen(function* () {
    const task = yield* actual
    const result = yield* Fiber.await(task).pipe(Effect.timeoutOption(1000))
    if (Option.isNone(result)) {return { complete: false, settled: false, debts: [{ kind: "commands-cleanup-pending" }] }}
    return yield* observed(task, result.value)
  })
  const finalize = Effect.gen(function* () {
    const task = yield* actual
    return yield* observed(task, yield* Fiber.await(task))
  })
  return { close, finalize }
}
