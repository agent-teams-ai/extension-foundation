import { Effect } from "effect"
import type { States, StateRef } from "../ports/neighbours.ts"
import { guardedRef } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"

export const writeGuarded = (guard: Guard, ref: StateRef, change: Parameters<States["write"]>[1]) =>
  Effect.flatMap(guardedRef(guard, ref, "change"), (found) => guard.states.write(found.ref, change))
