import { Effect } from "effect"
import type { StateCorruptionFailure, StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { StateRef, StateValue } from "../ports/installation.ts"
import { validatedCurrentValue, findState } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

export function readState(states: States, ref: StateRef): Effect.Effect<StateValue, StorageFailure | ValueFailure | StateCorruptionFailure> {
  return Effect.gen(function* () {
    const target = yield* findState(states, ref)
    const key = Object.freeze({ ...target.ref.key })
    const pinned = Object.freeze({ ...target.ref, key, subject: Object.freeze({ ...target.ref.subject }),
      installation: Object.freeze({ installationId: target.installation.installationId, generationId: target.installation.generationId, data: target.installation.data }),
    })
    const admission = states.custody.admission(key)
    return yield* validatedCurrentValue(states, { ...target, ref: pinned }).pipe(Effect.catchTag("StateCorrupt", error => Effect.gen(function* () {
      const current = yield* findState(states, pinned)
      if (current.key !== target.key || current.installation.installationId !== pinned.installation.installationId ||
        current.installation.generationId !== pinned.installation.generationId || current.installation.data !== pinned.installation.data ||
        states.custody.admission(key) !== admission) {
        return yield* states.records.failures.value(pinned.state, ["state changed"])
      }
      return yield* error
    })))
  })
}
