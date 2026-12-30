import { Effect } from "effect"
import { sameRunningSelection } from "../records/area-state.ts"
import { refuse } from "../records/guard.ts"
import { chosen } from "../../domain/choices.ts"
import type { AreaState } from "../records/area-state.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ChoiceSnapshot } from "../../domain/choice-snapshot.ts"

// Values returned by this read are preconditions, never permission or a grant.
export function choiceFacts(wired: ChoiceWiring, state: AreaState, target: string, contribution: string | undefined) {
  return Effect.gen(function* () {
    const active = state.active
    const selected = chosen(yield* wired.installations.choices(state.area), target)
    const named = [contribution, selected].filter((id): id is string => id !== undefined)
    const owners = active.filter(({ manifest }) => manifest.opens.operations.some(op => op.id === target) ||
      manifest.contributes.some(one => one.action === "add" && one.id === target))
    if (owners.length !== 1) {return yield* refuse(wired, "stale-review")}
    const contributors = named.map(id => active.filter(({ manifest }) => manifest.contributes.some(one => one.id === id && one.target === target && one.action === "replace")))
    if (contributors.some(one => one.length !== 1)) {return yield* refuse(wired, "stale-review")}
    if (named.some(id => !wired.neighbours.actions.replacementEligible(state.area, active, target, id))) {return yield* refuse(wired, "stale-review")}
    const descriptors = active.filter(one => one.manifest.opens.items.some(item => item.id === target))
    const plugins = [...new Set([owners.at(0)!.installation.key.plugin, ...descriptors.map(one => one.installation.key.plugin),
      ...contributors.map(one => one.at(0)!.installation.key.plugin)])].toSorted()
    if (plugins.length > 4) {return yield* refuse(wired, "stale-review")}
    const choices = yield* wired.installations.choices(state.area)
    if (chosen(choices, target) !== selected) {return yield* refuse(wired, "stale-review")}
    const slots = yield* Effect.forEach(plugins, plugin => wired.selection.observe({ area: state.area, plugin }))
    for (const slot of slots) {
      const current = active.find(one => one.installation.key.plugin === slot.key.plugin)?.installation
      const running = state.running.get(slot.key.plugin)
      if (slot.pending !== undefined || slot.installation === undefined || !slot.installation.enabled || current === undefined || running === undefined ||
        !sameRunningSelection(slot.installation, current) || !sameRunningSelection(slot.installation, running)) {return yield* refuse(wired, "stale-review")}
    }
    if (state.active !== active) {return yield* refuse(wired, "stale-review")}
    return { target, ...(contribution === undefined ? {} : { contribution }), ...(selected === undefined ? {} : { selected }), revision: choices.revision,
      slots: slots.map(slot => ({ plugin: slot.key.plugin, condition: slot.condition, installationId: slot.installation!.installationId,
        generationId: slot.installation!.generationId, headRevision: slot.installation!.headRevision, digest: slot.installation!.digest })) } satisfies ChoiceSnapshot
  })
}
