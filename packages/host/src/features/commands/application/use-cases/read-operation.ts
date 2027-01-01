import { Clock, Effect, Exit, Option } from "effect"
import { receiptDecision, sameRequester } from "../../domain/operation.ts"
import type { OperationObservation } from "../records/operation-observation.ts"
import type { Operations } from "../ports/operations.ts"
import type { Subject } from "../ports/records.ts"
import { refuse, requireManage } from "../records/guard.ts"
import type { Guarding } from "../records/guard.ts"

/** Status is read-only and survives a lost response; possession of its ID grants nothing. */
export function readOperation(
  deps: Guarding & { readonly operations: Operations },
  area: string,
  request: { readonly plugin: string; readonly operation: string; readonly by: Subject },
) {
  return Effect.gen(function* () {
    const { plugin, operation, by } = request
    yield* requireManage(deps, area, by)
    if ([plugin, operation].some((id) => typeof id !== "string" || id.length === 0 || id.length > 1024 || !id.isWellFormed())) {
      return yield* refuse(deps, "invalid-operation")
    }
    const observed = yield* Effect.exit(deps.operations.outcome({ area, plugin }, operation))
    yield* requireManage(deps, area, by)
    if (Exit.isFailure(observed)) {
      if (Exit.hasInterrupts(observed)) {return yield* Effect.interrupt}
      return { operation, receipt: { kind: "authority-unavailable" } } satisfies OperationObservation
    }
    const fact = observed.value
    if (fact !== undefined && (!sameRequester(fact.binding.by, by) || fact.binding.operation !== operation)) {
      return yield* refuse(deps, "not-allowed")
    }
    const receipt = receiptDecision(fact, yield* Clock.currentTimeMillis)
    const execution = receipt.kind === "committed" && receipt.action !== "remove" ? deps.operations.execution({ area, plugin }, operation) : undefined
    return { operation, receipt, ...(receipt.kind === "committed" && execution?.operation === operation ? { execution } : {}) } satisfies OperationObservation
  }).pipe(Effect.timeoutOption(5000), Effect.map(Option.getOrElse(() => ({
    operation: request.operation, receipt: { kind: "authority-unavailable" },
  } satisfies OperationObservation))))
}
