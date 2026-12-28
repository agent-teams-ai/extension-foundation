import { randomUUID } from "node:crypto"
import { Clock, Effect } from "effect"
import type { ScheduledRun } from "../application/ports/instance.ts"

const unit: ReadonlyMap<string, number> = new Map([["m", 60_000], ["h", 3_600_000], ["d", 86_400_000]])
const limit = 5 * 60_000

export function interval(every: unknown): number | undefined {
  const match = typeof every === "string" ? /^([1-9][0-9]{0,3})([mhd])$/u.exec(every) : null
  const [, count, name = ""] = match ?? []
  const size = unit.get(name)
  return count === undefined || size === undefined ? undefined : Number(count) * size
}

/** One tick uses the same identity, deadline and background path for every tick source. */
export function tick(run: ScheduledRun): Effect.Effect<void> {
  return Effect.gen(function* () {
    if (!run.alive()) { return }
    const activity = randomUUID()
    const deadline = (yield* Clock.currentTimeMillis) + limit
    if (!run.alive()) { return }
    yield* Effect.exit(run.run(activity, deadline))
  })
}

/** A fixed grid: runs never overlap, and a run whose time passed meanwhile is skipped. */
export function schedule(run: ScheduledRun): Effect.Effect<void> {
  return Effect.gen(function* () {
    let next = (yield* Clock.currentTimeMillis) + run.every
    for (;;) {
      yield* Effect.sleep(next - (yield* Clock.currentTimeMillis))
      // A failed run does not end the schedule; a plugin that is gone does.
      yield* tick(run)
      if (!run.alive()) {
        return
      }
      const now = yield* Clock.currentTimeMillis
      while (next <= now) {
        next += run.every
      }
    }
  })
}
