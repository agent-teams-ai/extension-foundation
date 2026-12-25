import { randomUUID } from "node:crypto"
import { Clock, Effect, Exit, Cause as EffectCause, Option } from "effect"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

const unit: { readonly [name: string]: number } = { m: 60_000, h: 3_600_000, d: 86_400_000 }
const limit = 5 * 60_000

export function interval(every: unknown): number | undefined {
  const match = typeof every === "string" ? /^([1-9][0-9]{0,3})([mhd])$/u.exec(every) : null
  const [, count, name = ""] = match ?? []
  const size = unit[name]
  return count === undefined || size === undefined ? undefined : Number(count) * size
}

const unavailable = (exit: Exit.Exit<unknown, CallFailed>): boolean =>
  Exit.isFailure(exit) &&
  Option.getOrUndefined(EffectCause.findErrorOption(exit.cause))?.code === "unavailable"

/** A fixed grid: runs never overlap, and a run whose time passed meanwhile is skipped. */
export function schedule(run: {
  readonly every: number
  readonly subject: Subject
  readonly call: (cause: Cause) => Effect.Effect<unknown, CallFailed>
}): Effect.Effect<void> {
  return Effect.gen(function* () {
    let next = (yield* Clock.currentTimeMillis) + run.every
    for (;;) {
      yield* Effect.sleep(next - (yield* Clock.currentTimeMillis))
      const activity = randomUUID()
      const deadline = (yield* Clock.currentTimeMillis) + limit
      const cause = { activity, root: activity, depth: 0, subject: run.subject, deadline }
      // A failed or timed out run does not end the schedule; a plugin that is gone does.
      const exit = yield* Effect.exit(run.call(cause).pipe(Effect.timeoutOption(limit)))
      if (unavailable(exit)) {
        return
      }
      const now = yield* Clock.currentTimeMillis
      while (next <= now) {
        next += run.every
      }
    }
  })
}
