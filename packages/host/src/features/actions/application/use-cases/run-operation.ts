import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { activityOf, admit, stillAdmitted } from "../operation/context.ts"
import type { Activity, Neighbours } from "../operation/context.ts"
import { terminalStep } from "../operation/terminal.ts"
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
    const { granted: answerers, refused } = yield* admit(activity, candidates, input)
    if (answerers.length === 0) {
      return yield* activity.failures.call("denied", refused)
    }
    const allowedChecks = yield* stillAdmitted(activity, checks, input)
    const allowedWraps = yield* stillAdmitted(activity, wraps, input)
    return { answerers, checks: allowedChecks, wraps: allowedWraps }
  })

interface Run {
  readonly operation: ReadyOperation
  readonly request: AccessRequest
  readonly settle: () => void
}

const perform = (activity: Activity, { operation, request, settle }: Run) =>
  Effect.gen(function* () {
    const { answerers, checks, wraps } = yield* prepare(activity, operation, request.input)
    let finalInput = request.input
    const final = (input: Json) => (finalInput = input)
    const { strict, input, output } = operation
    const readOnly = operation.declared.readOnly === true
    const terminal = terminalStep({ activity, request, answerers, checks, output, final, readOnly })
    const original = request.input
    const chain = { activity, strict, input, output, wraps, original, settle, terminal }
    const result = yield* wrapped(chain, { index: 0, input: structuredClone(original), outer: [] })
    return { result, finalInput }
  })

// The deadline covers the work until the innermost step has settled; a known outcome is never a `timeout`.
const withDeadline = <A>(activity: Activity, body: (settle: () => void) => Effect.Effect<A, CallFailure>) =>
  Effect.gen(function* () {
    const timeout = () => activity.failures.call("timeout", "later", { contributions: [...activity.busy].toSorted() })
    const left = activity.cause.deadline - (yield* Clock.currentTimeMillis)
    if (left <= 0) {
      return yield* timeout()
    }
    let settled = false
    const expiry = Effect.sleep(left).pipe(
      Effect.andThen(Effect.suspend(() => (settled ? Effect.never : Effect.fail(timeout())))),
    )
    return yield* Effect.raceFirst(body(() => (settled = true)), expiry)
  })

/** The participants of one operation in their order, and then its observers. */
export function runOperation(operations: Operations, request: AccessRequest): Effect.Effect<Json, CallFailure> {
  return Effect.suspend(() => {
    const { area, target, cause } = request
    const operation = operations.sets.get(area)?.operations.get(target)
    if (operation === undefined || (operation.handler ?? operation.replacement) === undefined) {
      return Effect.fail(operations.failures.call("unavailable", "later"))
    }
    const activity = activityOf(operations, area, cause)
    const work = withDeadline(activity, (settle) => perform(activity, { operation, request, settle }))
    const observed = Effect.tap(work, ({ result, finalInput }) =>
      operations.deliveries.observed({
        area, target, payload: { input: finalInput, output: result }, asked: finalInput, cause,
      }),
    )
    // The cascade counter of the first cause stays while the operation runs.
    return Effect.map(operations.deliveries.keeping(area, cause, observed), ({ result }) => result)
  })
}
