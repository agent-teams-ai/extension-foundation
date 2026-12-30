import { canonicalJson } from "@extension-foundation/core"
import { Effect } from "effect"
import type { StateRef } from "../ports/neighbours.ts"
import { guardedRef } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"

export const readGuarded = (guard: Guard, ref: StateRef) => Effect.gen(function* () {
  const found = yield* guardedRef(guard, ref, "read")
  const bound = yield* guard.states.resolve(found.ref)
  const sameTarget = () => Effect.gen(function* () {
    const current = yield* guard.states.resolve(bound.ref)
    if (canonicalJson({ ...current.object }) !== canonicalJson({ ...bound.object })) {
      return yield* guard.failures.value(ref.state, ["state changed"])
    }
    return current
  })
  const value = yield* guard.states.read(bound.ref).pipe(Effect.catchTag("StateCorrupt", (error) => Effect.gen(function* () {
    const current = yield* sameTarget()
    yield* guardedRef(guard, current.ref, "read")
    yield* sameTarget()
    return yield* error
  })))
  yield* guardedRef(guard, bound.ref, "read")
  return value
})
