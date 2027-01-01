import { Effect } from "effect"
import { authorizeForeign, resolveForeign } from "../records/foreign.ts"
import type { Foreign } from "../records/foreign.ts"
import type { Guard } from "../records/rights-check.ts"
export type { Foreign } from "../records/foreign.ts"
/** One target installation, data set and object mapping for the whole read. */
export const readForeign = (guard: Guard, foreign: Foreign) => Effect.gen(function* () {
  const key = { area: foreign.area, plugin: foreign.caller.plugin }
  const revocation = foreign.revocation ?? guard.revocation(key)
  const bound = yield* resolveForeign(guard, foreign)
  yield* authorizeForeign(guard, foreign, bound)
  const confirm = () => Effect.gen(function* () {
    const current = yield* resolveForeign(guard, { ...foreign, bound })
    yield* authorizeForeign(guard, foreign, current)
    yield* resolveForeign(guard, { ...foreign, bound })
    if (guard.revocation(key) !== revocation) {return yield* guard.failures.call("denied", "never")}
  })
  const value = (yield* guard.states.read(bound.ref).pipe(Effect.catchTag("StateCorrupt", () => Effect.gen(function* () {
    // Corruption is an owner-issued fact, disclosed only while this same target remains authorized.
    yield* confirm()
    return yield* guard.failures.call("failed", "never")
  })))).value
  yield* confirm()
  return value
}).pipe(Effect.catchTags({
  StorageFailed: () => Effect.fail(guard.failures.call("failed", "later")),
  InvalidValue: () => Effect.fail(guard.failures.call("unavailable", "later")),
}))
