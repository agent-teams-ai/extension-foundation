import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { refusals } from "../../domain/call-order.ts"
import type { Target } from "../../domain/call-order.ts"
import { rowsOf } from "../../domain/touched.ts"
import { readableRows, visibleAnswer } from "../../domain/visible-rows.ts"
import type { Allowed, Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape } from "../ports/call.ts"

/** Step 7a: rows of a `listed` answer that the caller has no permission for are taken out. */
export function filterList<Failure extends CallFailureShape>(
  dependencies: CallDependencies<Failure>,
  request: Request,
  target: Target,
  objects: Allowed["objects"],
): (output: Json) => Effect.Effect<Json, Failure> {
  return (output) => {
    const rows = target.listed === true ? rowsOf(output) : undefined
    const { returns } = target
    // The application itself with access to everything sees the list as it is. A plugin never does: only
    // `visible` says which rows are not for it, and without `returns` there is nothing to ask about.
    if (rows === undefined || (objects === "every" && request.caller === undefined)) {
      return Effect.succeed(output)
    }
    if (returns === undefined) {
      return Effect.fail(dependencies.refused(refusals.denied))
    }
    const readable = readableRows(returns, rows)
    const seen = Effect.suspend(() => dependencies.access.visible(request, readable.map((row) => row.object))).pipe(
      Effect.catchDefect(() => Effect.fail(dependencies.refused(refusals.denied))),
    )
    return dependencies.deadline.within(seen, request.cause.deadline, () => dependencies.refused(refusals.timeout)).pipe(
      Effect.map((visible) => visibleAnswer(output, rows.length, readable, visible)),
    )
  }
}
