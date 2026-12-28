import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { VersionReview } from "../records/version-facts.ts"
import type { VersionChoice } from "../../domain/version-choice.ts"
import { installationDecision, reviewBytes, versionDecision } from "../records/version-decision.ts"
import { refuse } from "../records/guard.ts"
import type { Reviewing } from "./review-install.ts"
import { rollbackPreview } from "./rollback-preview.ts"

export const recheckRollback = <Entry extends Item>(deps: Reviewing<Entry>, state: AreaState,
  input: VersionReview & { readonly choice: Extract<VersionChoice, { readonly action: "rollback" }>["choice"] }) => Effect.gen(function* () {
  const { facts, plugin, phase, choice } = input
  const active = state.active, choices = facts.choices
  const currentContext = () => state.active === active && reviewBytes(state.choices) === choices
  const plan = yield* rollbackPreview(deps, state, plugin), { current, slot, preview } = plan
  if (preview.manifest.id !== plugin || preview.digest !== facts.digest || slot.basis !== facts.basis ||
    (phase === "before-reserve" && (slot.condition !== facts.condition || slot.pending !== undefined)) || installationDecision(current) !== facts.current ||
    versionDecision({ ...preview, rollback: plan.rollback }) !== facts.display || !currentContext()) {return yield* refuse(deps, "revision-changed")}
  if (!plan.rollback.choices.includes(choice)) {return yield* refuse(deps, "data-problems")}
  if (preview.problems.length > 0) {return yield* refuse(deps, "need-problems")}
  if (preview.missing.some(need => !need.optional)) {return yield* refuse(deps, "requirements-missing")}
  return { ...plan, currentContext }
})
