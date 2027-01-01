import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { VersionReview } from "../records/version-facts.ts"
import { installationDecision, reviewBytes, versionDecision } from "../records/version-decision.ts"
import { refuse } from "../records/guard.ts"
import type { Reviewing } from "./review-install.ts"
import { previewPackage } from "./preview-package.ts"
import { updatePreview } from "./update-preview.ts"

export const recheckUpdate = <Entry extends Item>(deps: Reviewing<Entry>, state: AreaState,
  input: VersionReview) => Effect.gen(function* () {
  const { facts, plugin, phase } = input
  const active = state.active, choices = facts.choices
  const currentContext = () => state.active === active && reviewBytes(state.choices) === choices
  const preview = yield* previewPackage(deps.sources, { state, names: deps.neighbours.names, summary: deps.neighbours.summary }, facts.source)
  const slot = yield* deps.selection.observe({ area: state.area, plugin })
  const current = slot.installation
  if (current === undefined) {return yield* refuse(deps, "not-found")}
  const update = yield* updatePreview(deps, state.area, current, preview)
  if (preview.manifest.id !== plugin || preview.digest !== facts.digest || slot.basis !== facts.basis ||
    (phase === "before-reserve" && (slot.condition !== facts.condition || slot.pending !== undefined)) || installationDecision(current) !== facts.current ||
    versionDecision({ ...preview, update }) !== facts.display || !currentContext()) {return yield* refuse(deps, "revision-changed")}
  if (preview.digest === current.digest) {return yield* refuse(deps, "already-installed")}
  if (preview.problems.length > 0) {return yield* refuse(deps, "need-problems")}
  if (preview.missing.some((need) => !need.optional)) {return yield* refuse(deps, "requirements-missing")}
  if (update.data.problems.length > 0) {return yield* refuse(deps, "data-problems")}
  return { current, slot, preview, update, currentContext }
})
