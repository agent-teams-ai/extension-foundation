import type { Json } from "@extension-foundation/core"
import { Cause, Effect, Exit } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { AccessRequest } from "../ports/access.ts"
import type { CallFailure } from "../ports/failures.ts"
import { invoke, permitted, report } from "./context.ts"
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
  readonly final: (input: Json) => void
}

const deny = (activity: Activity) => Effect.fail(activity.failures.call("denied", "after-grant"))

// The wrappers may have moved the call: the caller is asked again, and an error is a refusal.
const callerStillAllowed = ({ activity, request }: Terminal, input: Json) =>
  activity.access.decide({ ...request, input }).pipe(
    Effect.catchCause((failure) =>
      Cause.hasInterruptsOnly(failure) ? Effect.interrupt : Effect.succeed("denied" as const),
    ),
    Effect.map((decision) => decision === "allowed"),
  )

// A participant without a grant for this input does not run: at the start and after a change of the input.
export const stillAdmitted = (activity: Activity, participants: readonly Participant[], input: Json) =>
  Effect.filter(participants, (participant) =>
    Effect.tap(permitted(activity, participant, input), (allowed) =>
      allowed ? Effect.void : report(activity, "participant-denied", { contribution: participant.id }),
    ),
  )

const onInput = (terminal: Terminal, input: Json) =>
  Effect.gen(function* () {
    const { activity, request, answerers, checks } = terminal
    if (sameJson(input, request.input)) {
      return { answerers, checks }
    }
    if (!(yield* callerStillAllowed(terminal, input))) {
      return yield* deny(activity)
    }
    return {
      answerers: yield* stillAdmitted(activity, answerers, input),
      checks: yield* stillAdmitted(activity, checks, input),
    }
  })

const refusalText = (answer: unknown): string | undefined =>
  typeof answer === "object" && answer !== null && "refuse" in answer && typeof answer.refuse === "string"
    && answer.refuse.length <= 500 && Object.keys(answer).length === 1
    ? answer.refuse
    : undefined

const check = (activity: Activity, participant: Participant, input: Json) =>
  Effect.gen(function* () {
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
    const { answerers, checks } = yield* onInput(terminal, input)
    const answerer = answerers.at(0)
    if (answerer === undefined) {
      return yield* deny(activity)
    }
    const answers = yield* Effect.forEach(checks, (p) => check(activity, p, input), { concurrency: 8 })
    const refusals = answers.filter((answer) => answer !== null)
    if (refusals.length > 0) {
      return yield* activity.failures.call("failed", "never", { reason: "refused", refusals })
    }
    terminal.final(input)
    const result = yield* invoke(activity, answerer, { input: structuredClone(input) })
    // Checked before any wrapper or observer sees it. The effect may have happened: no second run.
    if (!terminal.output(result)) {
      const detail = { reason: "invalid-output", contribution: answerer.id }
      return yield* activity.failures.call("failed", "never", detail)
    }
    return structuredClone(result)
  })
