import type { Manifest } from "@extension-foundation/core"
import { planActions } from "../../domain/participants.ts"
import type { ActionPlan, PlanChoices, PlannedOperation } from "../../domain/participants.ts"
import { effectOf } from "../../domain/effect-rank.ts"
import { matcher } from "../operation/values.ts"
import type { Matches } from "../operation/values.ts"
import type { Capabilities } from "../ports/access.ts"

export interface ReadyOperation extends PlannedOperation {
  readonly strict: boolean
  readonly input: Matches
  readonly output: Matches
}

export interface ReadySet {
  readonly plan: ActionPlan
  readonly operations: ReadonlyMap<string, ReadyOperation>
  readonly events: ReadonlyMap<string, Matches>
}

export type Sets = Map<string, ReadySet>

const ready = (plan: ActionPlan, capabilities: Capabilities): ReadonlyMap<string, ReadyOperation> => {
  const effects = new Map(capabilities.list().map((c) => [c.id, c.effect]))
  const sources = { operations: plan.operations, capability: (id: string) => effects.get(id) }
  return new Map(
    [...plan.operations].map(([id, operation]) => {
      const effect = effectOf(id, sources)
      const { declared } = operation
      const strict = effect === "send" || effect === "run" || declared.onWrapError === "stop"
      return [id, { ...operation, strict, input: matcher(declared.input), output: matcher(declared.output) }]
    }),
  )
}

/** Computes the whole new set and swaps it in one assignment: running operations keep the old one. */
export function refreshActions(
  state: { readonly sets: Sets; readonly capabilities: Capabilities },
  area: string,
  installed: { readonly manifests: readonly Manifest[]; readonly choices: PlanChoices },
) {
  const plan = planActions(installed.manifests, installed.choices)
  const events = new Map([...plan.events].map(([id, event]) => [id, matcher(event.data)]))
  state.sets.set(area, { plan, events, operations: ready(plan, state.capabilities) })
  return plan.conflicts
}
