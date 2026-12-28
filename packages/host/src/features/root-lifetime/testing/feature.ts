import type { Effect, Scope } from "effect"
import type { RootLifetime } from "../contracts/lifetime.ts"
import { buildRootLifetimeTestModule } from "../composition/testing-feature.ts"

/** Uses the owner's original fixture and TEST assembly; adds no writer or lifetime. */
export function createRootLifetimeTestModule(lifetime: Effect.Effect<RootLifetime, never, Scope.Scope>) {
  return buildRootLifetimeTestModule(lifetime)
}
