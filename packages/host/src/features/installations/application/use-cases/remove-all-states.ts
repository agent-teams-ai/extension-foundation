import { Effect, RcMap } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/installation.ts"
import { listRecords, readRecord, removeRecord } from "../records/access.ts"
import { changeCell } from "../records/cells.ts"
import type { Publish } from "../records/cells.ts"
import { initialValue } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

const ATTEMPTS = 16

const removeStored = (states: States, key: string): Effect.Effect<void, StorageFailure> =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const stored = yield* readRecord(states.records, "state", key)
      if (stored === undefined || (yield* removeRecord(states.records, "state", stored))) {
        return
      }
    }
    return yield* states.records.failures.storage(new Error(`state record ${key} keeps changing`))
  })

const removeOne = (states: States, key: string) =>
  Effect.scoped(
    Effect.flatMap(RcMap.get(states.memory.cells, key), (cell) =>
      changeCell(cell, (publish: Publish) =>
        Effect.map(removeStored(states, key), () => {
          states.memory.session.delete(key)
          if (cell.current !== undefined) {
            publish(initialValue(cell.initial), cell.initial)
          }
        }),
      ),
    ),
  )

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
