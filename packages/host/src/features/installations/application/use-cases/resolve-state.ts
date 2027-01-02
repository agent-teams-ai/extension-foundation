import { Effect } from "effect"
import { objectOfKey } from "../../domain/state-address.ts"
import type { StateRef } from "../ports/installation.ts"
import { findState } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

/** Resolves one immutable state binding before a guarded asynchronous read. */
export const resolveState = (states: States, ref: StateRef) => states.custody.share(ref.key, Effect.gen(function* () {
  const target = yield* findState(states, ref)
  const object = target.declared.for === "object" ? objectOfKey(target.declared, target.ref.itemKey) : undefined
  if (object !== undefined && "problems" in object) {return yield* states.records.failures.value(ref.state, object.problems)}
  const installation = Object.freeze({ installationId: target.installation.installationId, generationId: target.installation.generationId, data: target.installation.data })
  const pinned = Object.freeze({ ...target.ref, key: Object.freeze({ ...target.ref.key }), subject: Object.freeze({ ...target.ref.subject }), installation })
  return { ref: pinned, ...(object === undefined ? {} : { object }) }
}))
