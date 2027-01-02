import { Effect, Fiber, Schedule } from "effect"
import type { Scope } from "effect"
import type { Submissions } from "./submissions.ts"

/** One native timer for the existing commands owner, covering only its opened areas. */
export function maintenanceIn(scope: Scope.Scope, submissions: Submissions, input: {
  readonly current: () => boolean
  readonly daily: () => Effect.Effect<void>
}) {
  let timer: Fiber.Fiber<unknown> | undefined
  const pass = (work: Effect.Effect<void>) => Effect.gen(function* () {
    if (!input.current()) {return}
    const actual = yield* submissions.start(work)
    yield* Fiber.join(actual)
  })
  return {
    /** The open pass is supplied explicitly; schedule waits a whole day before its first pass. */
    opened: (work: Effect.Effect<void>) => Effect.gen(function* () {
      yield* pass(work)
      if (!input.current() || timer !== undefined) {return}
      timer = yield* Effect.forkIn(Effect.schedule(Effect.suspend(() => pass(input.daily())), Schedule.spaced("1 day")), scope)
    }),
    close: Effect.suspend(() => timer === undefined ? Effect.void : Fiber.interrupt(timer).pipe(Effect.asVoid)),
  }
}
