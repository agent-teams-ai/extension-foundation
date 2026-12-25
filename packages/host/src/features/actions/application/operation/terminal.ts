import type { Json } from "@extension-foundation/core"
import { Effect, Exit } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { CallFailure } from "../ports/failures.ts"
import { decide, invoke, permitted, report } from "./context.ts"
import type { Activity } from "./context.ts"
import { isJson, sameJson } from "./values.ts"

export interface Terminal {
  readonly activity: Activity
  readonly operation: string
  readonly original: Json
  readonly participants: readonly Participant[]
  readonly checks: readonly Participant[]
  readonly answerer: Participant
  readonly final: (input: Json) => void
}

// The wrappers may have moved the call: the caller and every participant are asked again.
const stillAllowed = (terminal: Terminal, input: Json) =>
  Effect.gen(function* () {
    const { activity, operation } = terminal
    if ((yield* decide(activity, { target: operation, input })) === "denied") {
      return false
    }
    const answers = yield* Effect.forEach(terminal.participants, (p) => permitted(activity, p, input))
    return !answers.includes(false)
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
    if (!sameJson(input, terminal.original) && !(yield* stillAllowed(terminal, input))) {
      return yield* activity.failures.call("denied", "after-grant")
    }
    const answers = yield* Effect.forEach(terminal.checks, (p) => check(activity, p, input), { concurrency: 8 })
    const refusals = answers.filter((answer) => answer !== null)
    if (refusals.length > 0) {
      return yield* activity.failures.call("failed", "never", { reason: "refused", refusals })
    }
    terminal.final(input)
    const output = yield* invoke(activity, terminal.answerer, { input: structuredClone(input) })
    if (!isJson(output)) {
      return yield* activity.failures.call("failed", "never", { reason: "invalid-output" })
    }
    return structuredClone(output)
  })
