import { Cause, Clock, Effect, Exit } from "effect"
import type { AccessRequest, Decision } from "../ports/access.ts"
import type { Draft } from "../ports/questions.ts"
import { guarded } from "../decision/read.ts"
import type { Env, Run } from "../decision/run.ts"
import { settle } from "../decision/settle.ts"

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

export function decide(env: Env, request: AccessRequest, proof?: Run["proof"]): Effect.Effect<Decision> {
  return Effect.gen(function* () {
    const settled = yield* settle(env, request, proof)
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
