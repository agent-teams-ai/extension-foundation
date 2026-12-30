import { Effect } from "effect"
import { sameRunningSelection } from "../records/area-state.ts"
import { refuse } from "../records/guard.ts"
import type { AreaState } from "../records/area-state.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ChoiceSnapshot } from "../../contracts/commands.ts"

// Values returned by this read are preconditions, never permission or a grant.
export function choiceFacts(wired: ChoiceWiring, state: AreaState, target: string, contribution: string | undefined) {
  return Effect.gen(function* () {
    const active = state.active
    const selected = (yield* wired.installations.choices(state.area)).picked[target]
    const named = [contribution, selected].filter((id): id is string => id !== undefined)
    const owners = active.filter(({ manifest }) => manifest.opens.operations.some(op => op.id === target) ||
      manifest.contributes.some(one => one.action === "add" && one.id === target))
    if (owners.length !== 1) return yield* refuse(wired, "stale-review")
    const contributors = named.map(id => active.filter(({ manifest }) => manifest.contributes.some(one => one.id === id && one.target === target && one.action === "replace")))
    if (contributors.some(one => one.length !== 1)) return yield* refuse(wired, "stale-review")
    const owner = owners[0]!
    const operation = owner.manifest.opens.operations.find(one => one.id === target)
    const openedItem = owner.manifest.opens.items.find(one => one.id === target)
    const allowed = operation?.allow.includes("replace") ?? openedItem?.allow.includes("replace") ?? false
    if (!allowed && contributors.some(one => one[0]!.installation.key.plugin !== owner.installation.key.plugin)) return yield* refuse(wired, "stale-review")
    const plugins = [...new Set([owners[0]!.installation.key.plugin, ...contributors.map(one => one[0]!.installation.key.plugin)])].sort()
    const choices = yield* wired.installations.choices(state.area)
    if (choices.picked[target] !== selected) return yield* refuse(wired, "stale-review")
    const slots = yield* Effect.forEach(plugins, plugin => wired.selection.observe({ area: state.area, plugin }))
    for (const slot of slots) {
      const current = active.find(one => one.installation.key.plugin === slot.key.plugin)?.installation
      const running = state.running.get(slot.key.plugin)
      if (slot.pending !== undefined || slot.installation === undefined || !slot.installation.enabled || current === undefined || running === undefined ||
        !sameRunningSelection(slot.installation, current) || !sameRunningSelection(slot.installation, running)) return yield* refuse(wired, "stale-review")
    }
    if (state.active !== active) return yield* refuse(wired, "stale-review")
    return { target, ...(contribution === undefined ? {} : { contribution }), ...(selected === undefined ? {} : { selected }), revision: choices.revision,
      slots: slots.map(slot => ({ plugin: slot.key.plugin, condition: slot.condition, installationId: slot.installation!.installationId,
        generationId: slot.installation!.generationId, headRevision: slot.installation!.headRevision, digest: slot.installation!.digest })) } satisfies ChoiceSnapshot
  })
}
