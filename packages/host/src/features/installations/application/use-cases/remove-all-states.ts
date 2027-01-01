import { Effect } from "effect"
import { keyParts, prefixRange, recordKey } from "../../domain/record-key.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/installation.ts"
import { listRecords } from "../records/access.ts"
import { removeOne } from "../records/remove-state.ts"
import { stateDeletion } from "../records/state-deletion.ts"
import type { DeleteApproval } from "../records/state-deletion.ts"
import type { States } from "../records/state-lookup.ts"

/** The exact archive marker remains recoverable and is removed by I7 last. Legacy sets are outside its scope. */
export function removeAllStates(states: States, input: PluginKey, requested?: DeleteApproval): Effect.Effect<void, StorageFailure> {
  return Effect.gen(function* () {
    const plugin = Object.freeze({ area: input.area, plugin: input.plugin })
    const approval = requested === undefined ? undefined : Object.freeze({ installationId: requested.installationId,
      ...(requested.archiveRevision === undefined ? {} : { archiveRevision: requested.archiveRevision }),
    })
    const scope = yield* stateDeletion(states, plugin, approval)
    return yield* states.custody.change(plugin, Effect.gen(function* () {
      yield* scope.validate
      for (const set of scope.data) {
        const prefix = yield* Effect.try({ try: () => recordKey(plugin.area, plugin.plugin, set), catch: states.records.failures.storage })
        const stored = yield* listRecords(states.records, "state", prefixRange(prefix))
        const inMemory = [...states.memory.session.keys(), ...states.memory.live.keys()].filter(key => key.startsWith(prefix))
        const keys = new Set([...stored.map(record => record.key), ...inMemory])
        for (const key of keys) {
          const valid = yield* Effect.try({ try: () => key.startsWith(prefix) && keyParts(key).length === 6 && recordKey(...keyParts(key)) === key, catch: states.records.failures.storage })
          if (!valid) {return yield* states.records.failures.storage({ code: "cleanup-corrupt-key", target: plugin.plugin })}
          yield* scope.validate
          yield* removeOne(states, key)
        }
      }
    }))
  })
}
