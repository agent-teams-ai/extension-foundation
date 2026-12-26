import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { AccessPorts } from "./access.contracts.ts"
import { testAccessDeclaration } from "./access.declaration.ts"
import { testAllowAll } from "../adapters/test-allow-all.ts"

export const testAccessModule = implement<AccessPorts>()(testAccessDeclaration, () =>
  Effect.succeed({ instance: testAllowAll, capabilities: { "extension-foundation/host/access": testAllowAll } }),
)
