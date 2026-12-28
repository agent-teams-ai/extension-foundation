import { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { installFacts } from "../records/install-facts.ts"
import { refuse } from "../records/guard.ts"
import { reviewedReuse } from "../records/reuse.ts"
import { reviewBytes, versionDecision } from "../records/version-decision.ts"
import { previewPackage } from "./preview-package.ts"
import { reusePreview } from "./reuse-preview.ts"
import type { Reviewing } from "./review-install.ts"

/** Revalidates the same offered installation before claiming its original opaque reference. */
export function planInstall<Permission extends Item>(deps: Reviewing<Permission>, state: AreaState,
  review: { readonly facts: NonNullable<ReturnType<typeof installFacts>>; readonly plugin: string; readonly reviewed: Json }) {
  return Effect.gen(function* () {
    const { facts, plugin } = review, key = { area: state.area, plugin }
    const active = state.active, currentContext = () => state.active === active && reviewBytes(state.choices) === facts.choices
    const preview = yield* previewPackage<Permission>(deps.sources, { state, names: deps.neighbours.names, summary: deps.neighbours.summary }, facts.source)
    const slot = yield* deps.selection.observe(key), archive = yield* deps.archive.get(key)
    const reused = reviewedReuse(review.reviewed)
    if (reused === undefined ? archive !== undefined : archive === undefined || archive.deleting !== undefined || reviewBytes(archive) !== reused.bytes) {return yield* refuse(deps, "revision-changed")}
    const reuse = archive === undefined ? undefined : yield* reusePreview(deps, state.area, archive, preview)
    if (slot.condition !== facts.condition || slot.pending !== undefined || slot.installation !== undefined ||
      versionDecision({ ...preview, ...(reuse === undefined ? {} : { reuse }) }) !== facts.display || !currentContext()) {return yield* refuse(deps, "revision-changed")}
    if (preview.problems.length > 0) {return yield* refuse(deps, "need-problems")}
    if (reuse !== undefined && reuse.data.problems.length > 0) {return yield* refuse(deps, "data-problems")}
    return { preview, slot, archive, currentContext }
  })
}
