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
  readonly authorize?: () => Effect.Effect<void, StorageFailure | ValueFailure>
  readonly expected?: number
}
type Failure = StorageFailure | ValueFailure | RevisionFailure

// Another process may write between the read and the save; without `expected` the write is tried again.
const ATTEMPTS = 16

// Runs under the permit of the key, and looks the state up again there: the plugin may have been removed, or removed
// and installed anew, while the write waited. A new installation accepts it, so whoever stops a plugin (I1) must also
// revoke the state port it was given.
const commit = (states: States, target: StateTarget, change: Change, admission: symbol) =>
  Effect.gen(function* () {
    const { key, ref } = target
    const { activity, expected } = change
    const current = yield* findState(states, ref)
    if (current.key !== key || current.installation.installationId !== target.installation.installationId ||
      current.installation.generationId !== target.installation.generationId) {
      return yield* states.records.failures.value(ref.state, ["state changed"])
    }
    const { declared } = current
    const checked = checkStateValue(declared.value, change.value)
    if ("problems" in checked) {
      return yield* states.records.failures.value(ref.state, checked.problems)
    }
    const { value } = checked
    const attempts = expected === undefined ? ATTEMPTS : 1
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const held = yield* currentValue(states, current)
      const revision = expected ?? held.revision
      if (change.authorize !== undefined) {yield* change.authorize()}
      if (states.custody.admission(ref.key) !== admission) {return yield* states.records.failures.value(ref.state, ["state changed"])}
      if (declared.keep === "session") {
        if (revision !== held.revision) {
          break
        }
        const next = Object.freeze({ revision: revision + 1, value, activity })
        states.memory.session.set(key, next)
        return { next, initial: declared.initial }
      }
      const written = yield* saveRecord(states.records, {
        kind: "state",
        key,
        value: { value, activity },
        expected: revision === 0 ? "absent" : revision,
      })
      if (written.saved) {
        return { next: Object.freeze({ revision: written.revision, value, activity }), initial: declared.initial }
      }
    }
    return yield* states.records.failures.revision(ref.state)
  })

export function writeState(states: States, ref: StateRef, change: Change): Effect.Effect<StateValue, Failure> {
  return Effect.gen(function* () {
    const target = yield* findState(states, ref)
    return yield* states.custody.share(ref.key, Effect.suspend(() => {
      const admission = states.custody.admission(ref.key)
      return Effect.scoped(Effect.flatMap(RcMap.get(states.memory.cells, target.key), (cell) =>
        changeCell(cell, (publish) =>
          Effect.map(commit(states, target, change, admission), ({ next, initial }) => {
            publish(next, initial)
            return next
          }),
        ),
      ))
    }))
  })
}
