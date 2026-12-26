import { Cause, Data, Effect } from "effect"

/** Why a request is refused for good. For diagnostics only: a plugin never sees it. */
export class Refused extends Data.TaggedError("Refused")<{ readonly reason: string }> {}

export const refused = (reason: string) => Effect.fail(new Refused({ reason }))

const ANSWER_LIMIT = "5 seconds"

/** A port that fails, breaks or does not answer in time refuses. */
export const guarded = <A>(call: () => Effect.Effect<A, unknown>, reason = "port"): Effect.Effect<A, Refused> =>
  Effect.suspend(call).pipe(
    Effect.timeout(ANSWER_LIMIT),
    Effect.catchCause((failure) => (Cause.hasInterruptsOnly(failure) ? Effect.interrupt : refused(reason))),
  )

export const promised = <A>(call: () => Promise<A>): Effect.Effect<A, Refused> =>
  guarded(() => Effect.tryPromise(call))
