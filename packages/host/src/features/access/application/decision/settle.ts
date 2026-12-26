import { Cause, Effect } from "effect"
import type { AccessRequest } from "../ports/access.ts"
import type { Draft } from "../ports/questions.ts"
import { check } from "./evaluate.ts"
import type { Granted } from "./grant-step.ts"
import { guarded, Refused } from "./read.ts"
import { startRun } from "./run.ts"
import type { Env, Run } from "./run.ts"

export type Settled =
  | { readonly kind: "granted"; readonly granted: Granted }
  | { readonly kind: "missing"; readonly drafts: readonly Draft[] }
  | { readonly kind: "refused"; readonly reason: string }

/** Takes the one-time grants; the first one that another root activity took is returned. */
const takeOnce = (run: Run) =>
  Effect.gen(function* () {
    for (const [id, key] of run.once) {
      // A port answer: only exactly `true` takes it.
      const taken: unknown = yield* guarded(() => run.env.grants.use(key, id, run.request.cause.root), "storage")
      if (taken !== true) {
        return id
      }
    }
    return null
  })

const judged = (env: Env, request: AccessRequest, excluded: ReadonlySet<string>): Effect.Effect<Settled, Refused> =>
  Effect.gen(function* () {
    const run = yield* startRun(env, request, excluded)
    const { target, input, caller, takesPart } = request
    const granted = yield* check(run, {
      target,
      input,
      ...(caller === undefined ? {} : { caller }),
      takesPart: takesPart === true,
      depth: 0,
    })
    if (run.missing.length > 0) {
      return { kind: "missing", drafts: run.missing }
    }
    const lost = yield* takeOnce(run)
    // As if that grant did not exist.
    return lost === null
      ? { kind: "granted", granted }
      : yield* judged(env, request, new Set([...excluded, lost]))
  })

/** Steps 1 to 6. Whatever goes wrong on the way refuses. */
export const settle = (env: Env, request: AccessRequest): Effect.Effect<Settled> =>
  Effect.suspend(() => judged(env, request, new Set())).pipe(
    Effect.catchCause((failure) => {
      if (Cause.hasInterruptsOnly(failure)) {
        return Effect.interrupt
      }
      const error = Cause.squash(failure)
      return Effect.succeed<Settled>({ kind: "refused", reason: error instanceof Refused ? error.reason : "invalid" })
    }),
  )
