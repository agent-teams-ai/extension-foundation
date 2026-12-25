import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import type { Participant } from "../../domain/participants.ts"
import { activityOf, permitted, report } from "../operation/context.ts"
import type { Activity, Neighbours } from "../operation/context.ts"
import { terminalStep } from "../operation/terminal.ts"
import { wrapped } from "../operation/wrappers.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Cause } from "../ports/running.ts"
import type { Deliveries } from "./emit-event.ts"
import type { ReadyOperation, Sets } from "./refresh-actions.ts"

export interface Operations extends Neighbours {
  readonly sets: Sets
  readonly deliveries: Deliveries
}

export interface OperationCall {
  readonly area: string
  readonly operation: string
  readonly input: Json
  readonly cause: Cause
}

// A participant without a grant does not run and sees nothing.
const admit = (activity: Activity, participants: readonly Participant[], input: Json) =>
  Effect.filter(participants, (participant) =>
    Effect.tap(permitted(activity, participant, input), (allowed) =>
      allowed ? Effect.void : report(activity, "participant-denied", { contribution: participant.id }),
    ),
  )

const prepare = (activity: Activity, operation: ReadyOperation, input: Json) =>
  Effect.gen(function* () {
    const { handler, replacement, checks, wraps } = operation
    const candidates = [replacement, handler].filter((p) => p !== undefined)
    const admitted = yield* admit(activity, candidates, input)
    const answerer = admitted.at(0)
    if (answerer === undefined) {
      return yield* activity.failures.call("denied", "after-grant")
    }
    const allowedChecks = yield* admit(activity, checks, input)
    const allowedWraps = yield* admit(activity, wraps, input)
    return { answerer, checks: allowedChecks, wraps: allowedWraps }
  })

const perform = (activity: Activity, operation: ReadyOperation, call: OperationCall) =>
  Effect.gen(function* () {
    const { answerer, checks, wraps } = yield* prepare(activity, operation, call.input)
    let finalInput = call.input
    const terminal = terminalStep({
      activity,
      operation: call.operation,
      original: call.input,
      participants: [answerer, ...checks, ...wraps],
      checks,
      answerer,
      final: (input) => (finalInput = input),
    })
    const { strict, input, output } = operation
    const chain = { activity, strict, input, output, wraps, terminal }
    const result = yield* wrapped(chain, 0, structuredClone(call.input))
    return { result, finalInput }
  })

const withDeadline = <A>(activity: Activity, body: Effect.Effect<A, CallFailure>) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    Effect.timeoutOrElse(body, {
      duration: Math.max(0, activity.cause.deadline - now),
      orElse: () =>
        Effect.fail(
          activity.failures.call("timeout", "later", { contributions: [...activity.busy].toSorted() }),
        ),
    }),
  )

/** The participants of one operation in their order, and then its observers. */
export function runOperation(operations: Operations, call: OperationCall): Effect.Effect<Json, CallFailure> {
  return Effect.suspend(() => {
    const operation = operations.sets.get(call.area)?.operations.get(call.operation)
    if (operation === undefined || (operation.handler ?? operation.replacement) === undefined) {
      return Effect.fail(operations.failures.call("unavailable", "later"))
    }
    const activity = activityOf(operations, call.area, call.cause)
    return Effect.tap(withDeadline(activity, perform(activity, operation, call)), ({ result, finalInput }) =>
      operations.deliveries.observed({
        area: call.area,
        target: call.operation,
        payload: { input: finalInput, output: result },
        cause: call.cause,
      }),
    ).pipe(Effect.map(({ result }) => result))
  })
}
