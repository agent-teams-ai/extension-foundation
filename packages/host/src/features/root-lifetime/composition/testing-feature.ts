import { declareModule, type CapabilitiesOf } from "@get-modular/assembly"
import { implement } from "@get-modular/effect"
import { Effect, type Scope } from "effect"
import type { RootLifetime } from "../contracts/lifetime.ts"
import { RootLifetimeContract } from "./root-lifetime.contracts.ts"

/** Declares a test neighbour around one existing fixture; adds no writer or lifetime. */
export function buildRootLifetimeTestModule(lifetime: Effect.Effect<RootLifetime, never, Scope.Scope>) {
  const declaration = declareModule({
    moduleId: "extension-foundation/host/root-lifetime", implementationId: "extension-foundation/host/root-lifetime/memory",
    owner: { authority: "extension-foundation", path: ["host"] }, provides: [RootLifetimeContract.provide()], slots: [],
  })
  return implement<CapabilitiesOf<typeof RootLifetimeContract>>()(declaration, () => Effect.map(lifetime, value =>
    ({ instance: value, capabilities: { "extension-foundation/host/root-lifetime": value } })))
}
