import { Clock, Effect } from "effect"
import type { ReviewAccess } from "../records/review-access.ts"
import type { AreaState } from "../records/area-state.ts"
import type { InstallationSlot, Subject } from "../ports/records.ts"
import { installationDecision, reviewBytes } from "../records/version-decision.ts"
import { requireManage, refuse } from "../records/guard.ts"
import { removalPreview } from "./removal-preview.ts"
import type { RemovalReviewing } from "./removal-preview.ts"

export function reviewRemoval(deps: RemovalReviewing & { readonly nextGeneration: (slot: InstallationSlot) => string | undefined }, state: AreaState,
  input: { readonly plugin: string; readonly by: Subject; readonly access: ReviewAccess }) {
  return Effect.gen(function* () {
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const plan = yield* removalPreview(deps, state.area, input.plugin)
    if (plan.slot.pending !== undefined) {return yield* refuse(deps, "change-pending")}
    const generationId = deps.nextGeneration(plan.slot)
    if (generationId === undefined) {return yield* refuse(deps, "capacity")}
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    const at = yield* Clock.currentTimeMillis
    const result = state.reviews.issue({ area: state.area, plugin: input.plugin, by: input.by,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }), action: "remove", choices: plan.display.choices,
      facts: { installationId: plan.current.installationId, generationId, condition: plan.slot.condition, basis: plan.slot.basis,
        current: installationDecision(plan.current), removedAt: at, archive: reviewBytes(plan.archive ?? null), display: reviewBytes(plan.display) } }, at, at + 300_000)
    if ("ok" in result) {return yield* refuse(deps, result.code)}
    return { ...plan.display, ...result }
  })
}
