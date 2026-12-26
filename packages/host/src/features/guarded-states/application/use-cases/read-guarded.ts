import { Effect } from "effect"
import type { StateRef } from "../ports/neighbours.ts"
import { guardedRef } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"

export const readGuarded = (guard: Guard, ref: StateRef) =>
  Effect.flatMap(guardedRef(guard, ref, "read"), (found) => guard.states.read(found.ref))
