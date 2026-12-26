import { Cause, Clock, Effect, Exit } from "effect"
import type { AccessRequest, Decision } from "../ports/access.ts"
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
      const taken: unknown = yield* guarded(() => run.env.grants.use(key, id, run.request.cause.root))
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

/** Step 7: one question for each different thing that is missing. */
const ask = (env: Env, drafts: readonly Draft[]) =>
  Effect.gen(function* () {
    const different = new Map(drafts.map((draft) => [JSON.stringify(draft), draft]))
    for (const draft of different.values()) {
      const at = yield* Clock.currentTimeMillis
      yield* guarded(() => env.questions.ask({ ...draft, at }), "storage")
    }
  })

function refusal(env: Env, request: AccessRequest, why: {
  readonly retry: "after-grant" | "never"
  readonly reason: string
}): Effect.Effect<Decision> {
  const { area, target, caller, cause } = request
  const record = guarded(() => env.diagnostics.record(area, {
    code: "denied",
    ...(caller === undefined ? {} : { contribution: caller.contribution }),
    activity: cause.activity,
    detail: { target, reason: why.reason },
  }))
  // A diagnostic that cannot be written changes nothing about the answer.
  return Effect.as(Effect.ignore(record), { allowed: false, ...why })
}

export function decide(env: Env, request: AccessRequest): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const settled = yield* settle(env, request)
    if (settled.kind === "refused") {
      return yield* refusal(env, request, { retry: "never", reason: settled.reason })
    }
    if (settled.kind === "missing") {
      const asked = yield* Effect.exit(ask(env, settled.drafts))
      if (Exit.isFailure(asked)) {
        return yield* Cause.hasInterruptsOnly(asked.cause)
          ? Effect.interrupt
          : refusal(env, request, { retry: "never", reason: "storage" })
      }
      return yield* refusal(env, request, { retry: "after-grant", reason: "missing" })
    }
    const { limits, objects } = settled.granted
    // The only place that allows.
    return { allowed: true as const, limits, objects }
  })
}
