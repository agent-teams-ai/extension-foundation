import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { connectionsDeclaration } from "./connections.declaration.ts"
import type { ConnectionsPorts } from "./connections.contracts.ts"
import { connectionsOf } from "./connections-of.ts"

export const connectionsModule = implement<ConnectionsPorts>()(connectionsDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const connections = connectionsOf(dependencies, yield* Effect.context())
    yield* Effect.addFinalizer(() => connections.close().pipe(Effect.orDie))
    return { instance: connections.port, capabilities: { "extension-foundation/host/connections": connections.port } }
  }),
)
