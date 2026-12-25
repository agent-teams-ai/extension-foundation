import type { Json } from "@extension-foundation/core"
import { Effect, RcMap } from "effect"
import { checkStateValue } from "../../domain/state-value.ts"
import type { RevisionFailure, StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { StateRef, StateValue } from "../ports/installation.ts"
import { saveRecord } from "../records/access.ts"
import { changeCell } from "../records/cells.ts"
import { currentValue, findState } from "../records/state-lookup.ts"
import type { States, StateTarget } from "../records/state-lookup.ts"

interface Change {
  readonly value: Json
  readonly activity: string
  readonly expected?: number
}
type Failure = StorageFailure | ValueFailure | RevisionFailure

// Another process may write between the read and the save; without `expected` the write is tried again.
const ATTEMPTS = 16

const commit = (states: States, target: StateTarget, change: Change): Effect.Effect<StateValue, Failure> =>
  Effect.gen(function* () {
    const { key, declared, ref } = target
    const { value, activity, expected } = change
    const attempts = expected === undefined ? ATTEMPTS : 1
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const current = yield* currentValue(states, target)
      const revision = expected ?? current.revision
      if (declared.keep === "session") {
        if (revision !== current.revision) {
          break
        }
        const next = Object.freeze({ revision: revision + 1, value, activity })
        states.memory.session.set(key, next)
        return next
      }
      const written = yield* saveRecord(states.records, {
        kind: "state",
        key,
        value: { value, activity },
        expected: revision === 0 ? "absent" : revision,
      })
      if (written.saved) {
        return Object.freeze({ revision: written.revision, value, activity })
      }
    }
    return yield* states.records.failures.revision(ref.state)
  })

export function writeState(states: States, ref: StateRef, change: Change): Effect.Effect<StateValue, Failure> {
  return Effect.gen(function* () {
    const target = yield* findState(states, ref)
    const checked = checkStateValue(target.declared.value, change.value)
    if ("problems" in checked) {
      return yield* states.records.failures.value(ref.state, checked.problems)
    }
    return yield* Effect.scoped(
      Effect.flatMap(RcMap.get(states.memory.cells, target.key), (cell) =>
        changeCell(cell, (publish) =>
          Effect.tap(commit(states, target, { ...change, value: checked.value }), (next) =>
            Effect.sync(() => {
              publish(next, target.declared.initial)
            }),
          ),
        ),
      ),
    )
  })
}
