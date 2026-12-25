import { Clock, Effect } from "effect"
import type { Deadline } from "../application/use-cases/run-call.ts"

/** Deadlines are milliseconds of the Effect `Clock`. */
export const clockDeadline: Deadline = Object.freeze({
  passed: (at: number) => Effect.map(Clock.currentTimeMillis, (now) => now >= at),
  after: (milliseconds: number) => Effect.map(Clock.currentTimeMillis, (now) => now + milliseconds),
  within: <A, E, L>(work: Effect.Effect<A, E>, at: number, late: () => L) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) =>
      Effect.timeoutOrElse(work, { duration: Math.max(0, at - now), orElse: () => Effect.fail(late()) })),
})
