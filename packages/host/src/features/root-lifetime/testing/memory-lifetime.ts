import { Effect } from "effect"
import { createLifetimes } from "../application/records/lifetimes.ts"
import type { RootLifetime } from "../contracts/lifetime.ts"

/** A neighbor for isolated feature tests; no durable grant or exclusive storage claim is made. */
export const createMemoryLifetime = (): Effect.Effect<RootLifetime, never, import("effect").Scope.Scope> =>
  Effect.gen(function* () {
    const { port, close } = createLifetimes({
      grants: { retireRoot: () => Effect.void, recoverRoots: () => Effect.void },
      session: { exclusiveOwner: Effect.succeed("test-profile") },
      dispatch: (work) => { Effect.runSync(work) },
    })
    yield* Effect.addFinalizer(() => Effect.sync(close))
    return { ...port, open: (area, root) => port.restored(area, true).pipe(Effect.andThen(port.open(area, root))) }
  })
