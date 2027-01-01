import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { createLifetimes } from "../application/records/lifetimes.ts"
import type { RootLifetime } from "../contracts/lifetime.ts"
import type { RootLifetimePorts } from "./root-lifetime.contracts.ts"
import { rootLifetimeDeclaration } from "./root-lifetime.declaration.ts"

export const rootLifetimeModule = implement<RootLifetimePorts>()(rootLifetimeDeclaration, ({ grants, session }) =>
  Effect.gen(function* () {
    const context = yield* Effect.context()
    const scope = yield* Effect.scope
    const dispatch = (work: Effect.Effect<void>) => {
      Effect.runForkWith(context)(Effect.forkIn(work, scope, { uninterruptible: true }).pipe(Effect.asVoid))
    }
    const { port, close } = createLifetimes({ grants, session, dispatch })
    yield* Effect.addFinalizer(() => Effect.sync(close))
    const lifetime: RootLifetime = Object.freeze(port)
    return { instance: lifetime, capabilities: { "extension-foundation/host/root-lifetime": lifetime } }
  }),
)
