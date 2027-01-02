import { Clock, Effect, Fiber, Option } from "effect"
import type { Json } from "@extension-foundation/core"
import type { ChangeAction } from "../contracts/operation.ts"
import type { ReviewAccess } from "../application/records/review-access.ts"
import type { AcceptedSubmission } from "../application/ports/submission.ts"
import type { Subject } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { refuse, requireManage } from "../application/records/guard.ts"
import type { Turns } from "./gate.ts"
import type { Submissions } from "./submissions.ts"
import type { Wired } from "./wiring.ts"
import { asPublished } from "./failures.ts"
import type { OperationObservation } from "../application/records/operation-observation.ts"
import { publishOperation } from "./publish-operation.ts"

/** Every reviewed business command uses the same bounded observer and original accepted witness. */
export function observeChangesIn(wired: Wired, state: AreaState, turns: Turns, submissions: Submissions) {
  return function observeChange<E>(
  input: { readonly preview: string; readonly by: Subject; readonly choice: string; readonly access: ReviewAccess; readonly action: ChangeAction;
    readonly bindingChoice: (facts: Json) => string | undefined },
  execute: (accepted: AcceptedSubmission) => Effect.Effect<OperationObservation, E>) {
  return Effect.gen(function* () {
    const deadline = (yield* Clock.currentTimeMillis) + 5000
    yield* turns.gate.open
    if (!input.access.current()) {return yield* refuse(wired, "stale-review")}
    yield* requireManage(wired, state.area, input.by)
    const reviewed = state.reviews.inspect(input.preview, { area: state.area, by: input.by,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, yield* Clock.currentTimeMillis)
    if (!reviewed.ok) {return yield* refuse(wired, reviewed.code)}
    if (reviewed.change.action !== input.action || !reviewed.change.choices.includes(input.choice)) {
      return yield* refuse(wired, input.action === "install" && reviewed.change.action === "update" ? "already-installed" : "review-mismatch")
    }
    const facts = reviewed.change.facts
    if (typeof facts !== "object" || facts === null || !("installationId" in facts) || typeof facts.installationId !== "string") {return yield* refuse(wired, "invalid-review")}
    const bindingChoice = input.bindingChoice(facts)
    if (bindingChoice === undefined) {return yield* refuse(wired, "invalid-review")}
    const task = yield* submissions.submit({ key: { area: state.area, plugin: reviewed.change.plugin }, operation: reviewed.operation,
      by: input.by, installationId: facts.installationId, action: input.action, choice: bindingChoice },
      (accepted) => asPublished(execute(accepted).pipe(Effect.map(publishOperation), Effect.ensuring(state.changes.emit(state.area)))))
    const remaining = Math.max(0, deadline - (yield* Clock.currentTimeMillis))
    const answer = yield* Fiber.await(task.fiber).pipe(Effect.timeoutOption(remaining))
    if (Option.isSome(answer)) {return yield* answer.value}
    return task.accepted.known()
      ? { operation: reviewed.operation, status: "pending" as const, action: input.action, stage: "accepted" as const }
      : { operation: reviewed.operation, status: "unavailable" as const, reason: "not-established" as const }
  })
  }
}
