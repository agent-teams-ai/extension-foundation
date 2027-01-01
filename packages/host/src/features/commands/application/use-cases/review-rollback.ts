import { Clock, Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { ReviewAccess } from "../records/review-access.ts"
import { installationDecision, reviewBytes, versionDecision } from "../records/version-decision.ts"
import { requireManage, refuse } from "../records/guard.ts"
import { rollbackPreview } from "./rollback-preview.ts"
import type { Reviewing } from "./review-install.ts"

export function reviewRollback<Entry extends Item>(deps: Reviewing<Entry>, state: AreaState,
  input: { readonly plugin: string; readonly by: Subject; readonly access: ReviewAccess }) {
  return Effect.gen(function* () {
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const active = state.active, choices = reviewBytes(state.choices)
    const planned = yield* rollbackPreview(deps, state, input.plugin)
    if (planned.slot.pending !== undefined) {return yield* refuse(deps, "change-pending")}
    const generationId = deps.nextGeneration(planned.slot)
    if (generationId === undefined) {return yield* refuse(deps, "capacity")}
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    if (state.active !== active || reviewBytes(state.choices) !== choices) {return yield* refuse(deps, "revision-changed")}
    const at = yield* Clock.currentTimeMillis, display = { ...planned.preview, rollback: planned.rollback }
    const reference = state.reviews.issue({ area: state.area, plugin: input.plugin, by: input.by, action: "rollback", choices: planned.rollback.choices,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }), facts: { source: planned.previous.source, digest: planned.previous.digest,
        condition: planned.slot.condition, basis: planned.slot.basis, display: versionDecision(display), choices, current: installationDecision(planned.current),
        installationId: planned.current.installationId, data: planned.current.digest === planned.previous.digest ? planned.current.data : deps.newActivity(),
        headRevision: deps.newActivity(), generationId } }, at, at + 300_000)
    if ("ok" in reference) {return yield* refuse(deps, reference.code)}
    return { ...display, ...reference, choices: planned.rollback.choices }
  })
}
