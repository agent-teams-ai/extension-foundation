import { Effect } from "effect"
import type { ScheduledRun } from "../features/running/index.ts"
import { tick } from "../features/running/index.ts"

/** A scoped tick source, owned by the existing schedule fiber. There is no timer or retry owner here. */
export function onceSchedules() {
  const registrations = new Set<ScheduledRun>()
  const schedule = (run: ScheduledRun): Effect.Effect<void> => Effect.acquireUseRelease(
    Effect.sync(() => { registrations.add(run); return run }),
    () => Effect.never,
    (owned) => Effect.sync(() => { registrations.delete(owned) }),
  )
  const once = () => Effect.forEach([...registrations], tick, { discard: true })
  return { schedule, once, registered: () => registrations.size }
}
