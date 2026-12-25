import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { activityOf } from "../operation/context.ts"
import type { Activity, Neighbours } from "../operation/context.ts"
import { stillAdmitted, terminalStep } from "../operation/terminal.ts"
import { wrapped } from "../operation/wrappers.ts"
import type { AccessRequest } from "../ports/access.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Deliveries } from "./emit-event.ts"
import type { ReadyOperation, Sets } from "./refresh-actions.ts"

export interface Operations extends Neighbours {
  readonly sets: Sets
  readonly deliveries: Deliveries
}

// A participant without a grant does not run and sees nothing.
const prepare = (activity: Activity, operation: ReadyOperation, input: Json) =>
  Effect.gen(function* () {
    const { handler, replacement, checks, wraps } = operation
    const candidates = [replacement, handler].filter((p) => p !== undefined)
    const answerers = yield* stillAdmitted(activity, candidates, input)
    if (answerers.length === 0) {
      return yield* activity.failures.call("denied", "after-grant")
    }
    const allowedChecks = yield* stillAdmitted(activity, checks, input)
    const allowedWraps = yield* stillAdmitted(activity, wraps, input)
    return { answerers, checks: allowedChecks, wraps: allowedWraps }
  })

const perform = (activity: Activity, operation: ReadyOperation, request: AccessRequest) =>
  Effect.gen(function* () {
    const { answerers, checks, wraps } = yield* prepare(activity, operation, request.input)
    let finalInput = request.input
    const final = (input: Json) => (finalInput = input)
    const { strict, input, output } = operation
    const terminal = terminalStep({ activity, request, answerers, checks, output, final })
    const chain = { activity, strict, input, output, wraps, terminal }
    const result = yield* wrapped(chain, 0, structuredClone(request.input))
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
export function runOperation(operations: Operations, request: AccessRequest): Effect.Effect<Json, CallFailure> {
  return Effect.suspend(() => {
    const { area, target, cause } = request
    const operation = operations.sets.get(area)?.operations.get(target)
    if (operation === undefined || (operation.handler ?? operation.replacement) === undefined) {
      return Effect.fail(operations.failures.call("unavailable", "later"))
    }
    const activity = activityOf(operations, area, cause)
    return Effect.tap(withDeadline(activity, perform(activity, operation, request)), ({ result, finalInput }) =>
      operations.deliveries.observed({ area, target, payload: { input: finalInput, output: result }, cause }),
    ).pipe(Effect.map(({ result }) => result))
  })
}
