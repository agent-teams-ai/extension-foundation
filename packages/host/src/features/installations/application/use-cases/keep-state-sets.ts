import { Effect } from "effect"
import { keyParts, prefixRange, recordKey } from "../../domain/record-key.ts"
import type { PluginKey } from "../ports/installation.ts"
import { listRecords } from "../records/access.ts"
import { collectManifests, protectedSets } from "../records/protected-sets.ts"
import { removeOne } from "../records/remove-state.ts"
import type { States } from "../records/state-lookup.ts"

/** A caller's list can add protection, never authorize removing an owned set. */
export const keepStateSets = (states: States, plugin: PluginKey, keep: readonly string[]) =>
  states.custody.change(plugin, Effect.gen(function* () {
    const prefix = recordKey(plugin.area, plugin.plugin)
    const stored = yield* listRecords(states.records, "state", prefixRange(prefix))
    const keys = new Set([...stored.map(one => one.key), ...states.memory.session.keys(), ...states.memory.live.keys()])
    let group = 0
    for (const key of keys) {
      if (!key.startsWith(prefix)) {continue}
      // Re-read before every destructive operation; interruption never retains a stale deletion list.
      const held = yield* protectedSets(states.records, plugin)
      const set = keyParts(key).at(2)
      if (set === undefined || held.has(set) || states.custody.holds(plugin.area).some(hold => hold.key.plugin === plugin.plugin && hold.set === set) || keep.includes(set) || states.memory.staging.has(recordKey(plugin.area, plugin.plugin, set))) {continue}
      yield* removeOne(states, key)
      if (++group % 64 === 0) {yield* Effect.yieldNow}
    }
    yield* collectManifests(states.records, states.custody, plugin.area)
  }))
