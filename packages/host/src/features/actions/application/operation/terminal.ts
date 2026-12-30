import type { Json } from "@extension-foundation/core"
import { Effect, Exit } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { AccessRequest, Retry } from "../ports/access.ts"
import type { CallFailure } from "../ports/failures.ts"
import { admit, decide, invoke, permitted, report, stillAdmitted } from "./context.ts"
import type { Activity } from "./context.ts"
import { sameJson } from "./values.ts"
import type { Matches } from "./values.ts"

export interface Terminal {
  readonly activity: Activity
  readonly request: AccessRequest
  /** The admitted replacement and handler: the first one that is still allowed answers. */
  readonly answerers: readonly Participant[]
  readonly checks: readonly Participant[]
  readonly output: Matches
  /** As the operation declares it. */
  readonly readOnly: boolean
  readonly final: (input: Json) => void
}

const deny = (activity: Activity, retry: Retry) => Effect.fail(activity.failures.call("denied", retry))

const onInput = (terminal: Terminal, input: Json) =>
  Effect.gen(function* () {
    const { activity, request, answerers, checks } = terminal
    if (sameJson(input, request.input)) {
      return { answerers, checks, refused: "never" as const }
    }
    // The wrappers may have moved the call: the caller is asked again, as the same caller.
    const { target, caller } = request
    const decision = yield* decide(activity, { target, input, ...(caller === undefined ? {} : { caller }) })
    if (!decision.allowed) {
      return yield* deny(activity, decision.retry)
    }
    const still = yield* admit(activity, answerers, input)
    return {
      answerers: still.granted,
      checks: yield* stillAdmitted(activity, checks, input),
      refused: still.refused,
    }
  })

const refusalText = (answer: unknown): string | undefined =>
  typeof answer === "object" && answer !== null && "refuse" in answer && typeof answer.refuse === "string"
    && answer.refuse.length <= 500 && Object.keys(answer).length === 1
    ? answer.refuse
    : undefined

const check = (activity: Activity, participant: Participant, input: Json) =>
  Effect.gen(function* () {
    const decision = yield* permitted(activity, participant, input)
    if (!decision.allowed) {return { contribution: participant.id, text: "check denied" }}
    const exit = yield* Effect.exit(invoke(activity, participant, { input: structuredClone(input) }))
    if (Exit.hasInterrupts(exit)) {
      return yield* Effect.interrupt
    }
    if (Exit.isSuccess(exit) && exit.value === true) {
      return null
    }
    const text = Exit.isSuccess(exit) ? refusalText(exit.value) : undefined
    if (text !== undefined) {
      return { contribution: participant.id, text }
    }
    yield* report(activity, "check-failed", { contribution: participant.id })
    return { contribution: participant.id, text: "check failed" }
  })

/** Checks on the final input, then the original or its replacement, exactly once. */
export const terminalStep = (terminal: Terminal) => (input: Json): Effect.Effect<Json, CallFailure> =>
  Effect.gen(function* () {
    const { activity } = terminal
    const { answerers, checks, refused } = yield* onInput(terminal, input)
    const answerer = answerers.at(0)
    if (answerer === undefined) {
      return yield* deny(activity, refused)
    }
    const answers = yield* Effect.forEach(checks, (p) => check(activity, p, input), { concurrency: 8 })
    const refusals = answers.filter((answer) => answer !== null)
    if (refusals.length > 0) {
      return yield* activity.failures.call("failed", "never", { reason: "refused", refusals })
    }
    terminal.final(input)
    const { readOnly } = terminal
    const decision = yield* permitted(activity, answerer, input)
    if (!decision.allowed) {return yield* deny(activity, decision.retry)}
    const result = yield* invoke(activity, answerer, { input: structuredClone(input), readOnly })
    // Checked before any wrapper or observer sees it. The effect may have happened: no second run.
    if (!terminal.output(result)) {
      const detail = { reason: "invalid-output", contribution: answerer.id }
      return yield* activity.failures.call("failed", "never", detail)
    }
    return structuredClone(result)
  })
