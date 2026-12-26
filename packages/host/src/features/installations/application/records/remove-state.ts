import { Effect, RcMap } from "effect"
import type { StorageFailure } from "../ports/failures.ts"
import { readRecord, removeRecord } from "./access.ts"
import { changeCell } from "./cells.ts"
import type { Publish } from "./cells.ts"
import { initialValue } from "./state-lookup.ts"
import type { States } from "./state-lookup.ts"

const ATTEMPTS = 16

export const removeStored = (states: States, key: string): Effect.Effect<void, StorageFailure> =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const stored = yield* readRecord(states.records, "state", key)
      if (stored === undefined || (yield* removeRecord(states.records, "state", stored))) {
        return
      }
    }
    return yield* states.records.failures.storage(new Error(`state record ${key} keeps changing`))
  })

export const removeOne = (states: States, key: string) =>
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
