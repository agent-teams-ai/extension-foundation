import type { EffectKind, Manifest } from "@extension-foundation/core"
import { planActions } from "../../domain/participants.ts"
import type { ActionPlan, PlanChoices, PlannedOperation } from "../../domain/participants.ts"
import { effectOf } from "../../domain/effect-rank.ts"
import { accessFacts } from "../../domain/facts.ts"
import { matcher } from "../operation/values.ts"
import type { Matches } from "../operation/values.ts"
import type { Capabilities } from "../ports/access.ts"

export interface ReadyOperation extends PlannedOperation {
  readonly effect: EffectKind
  readonly strict: boolean
  readonly input: Matches
  readonly output: Matches
}

export interface ReadySet {
  readonly plan: ActionPlan
  readonly operations: ReadonlyMap<string, ReadyOperation>
  readonly events: ReadonlyMap<string, Matches>
  /** Swapped with the plan in one step, so that no delivery sees one without the other. */
  readonly idle: ReadonlySet<string>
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
      return [id, { ...operation, effect, strict, input: matcher(declared.input), output: matcher(declared.output) }]
    }),
  )
}

/** Computes the whole new set and swaps it in one assignment: running operations keep the old one. */
export function refreshActions(
  state: { readonly sets: Sets; readonly capabilities: Capabilities; readonly applicationEvents: readonly string[] },
  area: string,
  installed: {
    readonly manifests: readonly Manifest[]
    readonly choices: PlanChoices
    readonly idle: ReadonlySet<string>
  },
) {
  const { manifests, choices } = installed
  const plan = planActions(manifests, choices)
  const events = new Map([...plan.events].map(([id, event]) => [id, matcher(event.data)]))
  state.sets.set(area, { plan, events, idle: new Set(installed.idle), operations: ready(plan, state.capabilities) })
  const known = new Map(state.capabilities.list().map((capability) => [capability.id, capability]))
  const facts = accessFacts({
    plan,
    manifests,
    applicationEvents: state.applicationEvents,
    effects: (id) => known.get(id)?.effect,
    importance: (id) => (known.get(id)?.importance === "ordinary" ? "ordinary" : "important"),
  })
  return { conflicts: plan.conflicts, facts }
}
