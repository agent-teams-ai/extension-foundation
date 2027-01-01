import { Effect } from "effect"
import { recordKey } from "../../domain/record-key.ts"
import type { PluginKey } from "../ports/installation.ts"
import type { StateMemory } from "../records/cells.ts"

/** Exact old subscriptions only; a delayed disposer cannot detach a successor on the same set. */
export const invalidateStateWatches = (memory: StateMemory, target: {
  readonly key: PluginKey; readonly installationId: string; readonly generationId: string; readonly data: string
}) => Effect.sync(() => {
  memory.watchEpoch.set(recordKey(target.key.area, target.key.plugin), Symbol())
  const prefix = recordKey(target.key.area, target.key.plugin, target.data)
  for (const [key, cell] of memory.live) {
    if (!key.startsWith(prefix)) {continue}
    for (const subscription of cell.listeners) {
      if (subscription.owner.installationId === target.installationId && subscription.owner.generationId === target.generationId && subscription.owner.data === target.data) {
        cell.listeners.delete(subscription)
      }
    }
  }
})
