import { Effect } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/installation.ts"
import { listRecords } from "../records/access.ts"
import { removeOne } from "../records/remove-state.ts"
import type { States } from "../records/state-lookup.ts"

export function removeAllStates(states: States, plugin: PluginKey): Effect.Effect<void, StorageFailure> {
  const prefix = recordKey(plugin.area, plugin.plugin)
  return Effect.gen(function* () {
    const stored = yield* listRecords(states.records, "state", prefixRange(prefix))
    const inMemory = [...states.memory.session.keys(), ...states.memory.live.keys()].filter((key) =>
      key.startsWith(prefix),
    )
    const keys = new Set([...stored.map((record) => record.key), ...inMemory])
    yield* Effect.forEach(keys, (key) => removeOne(states, key), { discard: true })
  })
}
