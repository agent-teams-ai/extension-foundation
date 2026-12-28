import { Effect } from "effect"
import type { States, StateRef } from "../ports/neighbours.ts"
import { guardedRef } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"

export const writeGuarded = (guard: Guard, ref: StateRef, change: Parameters<States["write"]>[1]) =>
  Effect.gen(function* () {
    if (ref.installation === undefined) {return yield* guard.failures.value(ref.state, ["installation binding required"])}
    const found = yield* guardedRef(guard, ref, "change")
    return yield* guard.states.write(found.ref, {
      ...change,
      authorize: () => Effect.asVoid(guardedRef(guard, found.ref, "change")),
    })
  })
