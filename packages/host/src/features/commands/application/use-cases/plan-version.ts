import { Effect } from "effect"
import type { VersionChoice } from "../../domain/version-choice.ts"
import type { Item } from "../ports/permissions.ts"
import type { VersionPreparation } from "../ports/version-application.ts"
import type { VersionReview } from "../records/version-facts.ts"
import type { AreaState } from "../records/area-state.ts"
import { refuse } from "../records/guard.ts"
import type { Reviewing } from "./review-install.ts"
import { recheckUpdate } from "./recheck-update.ts"
import { recheckRollback } from "./recheck-rollback.ts"

/** Both version commands feed the same accepted publication path and the same original native owner. */
export function planVersion<Entry extends Item>(deps: Reviewing<Entry>, state: AreaState, input: VersionReview & { readonly decision: VersionChoice }) {
  return Effect.gen(function* () {
    const { facts, plugin, phase, decision } = input
    const checked = yield* (decision.action === "update"
      ? recheckUpdate(deps, state, { facts, plugin, phase }).pipe(Effect.map(plan => ({ ...plan, kind: plan.update.data.set === "same" ? "same" as const : "migrate" as const, data: facts.data })))
      : recheckRollback(deps, state, { facts, plugin, phase, choice: decision.choice }).pipe(Effect.map(plan => ({ ...plan,
        kind: decision.choice === "before-update" ? "retained" as const : plan.current.digest === plan.previous.digest ? "same" as const : "take-back" as const,
        data: decision.choice === "before-update" ? plan.previous.data : facts.data }))))
    const { current, slot, preview, currentContext, data, kind } = checked
    const from = { manifest: yield* deps.sources.installations.manifest(state.area, current.digest), digest: current.digest, set: current.data }
    const to = { manifest: preview.manifest, digest: facts.digest, set: data }, key = current.key
    const keep = [current.data, ...(current.previous === undefined ? [] : [current.previous.data]), ...(current.later === undefined ? [] : [current.later.data])]
    let preparation: VersionPreparation
    if (kind === "same") {preparation = { kind }}
    else if (kind === "retained") {preparation = { kind }}
    else if (kind === "take-back") {
      if (current.previous === undefined) {return yield* refuse(deps, "revision-changed")}
      preparation = { kind, key, from, to, keep, before: current.previous.data }
    } else {
      const later = current.later === undefined ? undefined : { manifest: yield* deps.sources.installations.manifest(state.area, current.later.digest), digest: current.later.digest, set: current.later.data }
      preparation = { kind, key, from, to, keep, ...(later === undefined ? {} : { later }) }
    }
    if (!currentContext()) {return yield* refuse(deps, "revision-changed")}
    return { current, slot, preview, currentContext, data, preparation }
  })
}
