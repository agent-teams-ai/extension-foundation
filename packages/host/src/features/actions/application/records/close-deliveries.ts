import { Effect, Exit, Option } from "effect"
import type { Area, EventEnv, Open } from "./events.ts"
import { PERSIST_WAIT } from "./event-persistence.ts"

const phaseOf = (open: Open): string => {
  if (open.conflicted) { return "conflict" }
  if (open.initializing || open.revision === "absent") { return "storing" }
  if (open.saving !== undefined) { return "writing" }
  return open.unsaved ? "unsaved" : "closing"
}

/** Close the input first. Stored pending listeners are durable; unfinished writes remain owned. */
export const closeDeliveries = (env: EventEnv, areas: Iterable<Area>): Effect.Effect<{
  readonly complete: boolean; readonly settled: boolean; readonly debts: readonly unknown[]
}> => Effect.gen(function* () {
  const all = [...areas]
  for (const area of all) {
    area.closed = true
    area.wake()
  }
  yield* Effect.yieldNow
  const unresolved = all.some((area) => area.reading?.pending === true || [...area.open.values()].some((open) => open.initializing || open.saving !== undefined))
  const stopping = env.stop()
  // The original scope close remains retained. Do not make Host.close await a known outstanding write.
  const stopped = unresolved ? Option.none() : yield* Effect.tryPromise(() => stopping).pipe(Effect.exit, Effect.timeoutOption(PERSIST_WAIT))
  const settled = Option.isSome(stopped) && Exit.isSuccess(stopped.value)
  const debts: unknown[] = all.flatMap((area) => [...area.open.values()].flatMap((open) =>
    open.initializing || open.revision === "absent" || open.unsaved || open.saving !== undefined || !settled
      ? [{ kind: "event-delivery", identity: { area: area.name, event: open.name, eventId: open.id, root: open.record.cause.root },
        revision: open.revision, phase: phaseOf(open) }]
      : []))
  const pendingReads = all.filter((area) => area.reading?.pending === true).map((area) =>
    ({ kind: "event-load", identity: { area: area.name }, phase: "loading" }))
  debts.push(...pendingReads)
  if (!settled && debts.length === 0) {
    debts.push({ kind: "event-scope", phase: Option.isSome(stopped) ? "close-failed" : "closing" })
  }
  return { complete: settled && debts.length === 0, settled: settled && debts.length === 0, debts }
})
