import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { watchForeign } from "../application/use-cases/watch-foreign.ts"
import { readForeign } from "../application/use-cases/read-foreign.ts"
import { readGuarded } from "../application/use-cases/read-guarded.ts"
import { watchGuarded } from "../application/use-cases/watch-guarded.ts"
import { writeGuarded } from "../application/use-cases/write-guarded.ts"
import type { GuardedStates } from "../contracts/guarded-states.ts"
import { failures } from "./failures.ts"
import type { GuardedStatesPorts } from "./guarded-states.contracts.ts"
import { guardedStatesDeclaration } from "./guarded-states.declaration.ts"

export const guardedStatesModule = implement<GuardedStatesPorts>()(guardedStatesDeclaration, (dependencies) =>
  Effect.sync(() => {
    const { "plugin-states": states, access, rights, grants } = dependencies
    const guard = { states, access, rights, failures, revocation: grants.revocation }
    const guarded: GuardedStates = Object.freeze({
      invalidate: states.invalidate,
      resolve: states.resolve,
      read: (ref) => readGuarded(guard, ref),
      write: (ref, change) => writeGuarded(guard, ref, change),
      watch: (ref, listener) => watchGuarded(guard, ref, listener),
      removeAll: (key) => states.removeAll(key),
      objectOf: (ref) => states.objectOf(ref),
      moveObject: (area, from, to) => states.moveObject(area, from, to),
      watchForeign: (request, observer) => watchForeign(guard, grants, { ...request.wanted, ...request }, observer),
      readForeign: (area, caller, wanted, cause) => readForeign(guard, { area, caller, ...wanted, cause }),
    } satisfies GuardedStates)
    return { instance: guarded, capabilities: { "extension-foundation/host/guarded-states": guarded } }
  }),
)
