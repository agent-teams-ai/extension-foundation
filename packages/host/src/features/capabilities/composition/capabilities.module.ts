import { describeCapability, notify } from "@extension-foundation/core"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { Capabilities } from "../../access/contracts/capabilities.ts"
import { sha256 } from "../adapters/sha256.ts"
import { combineCapabilities } from "../application/use-cases/combine.ts"
import type { CapabilitiesPorts } from "./capabilities.contracts.ts"
import { capabilitiesDeclaration } from "./capabilities.declaration.ts"

export const capabilitiesModule = implement<CapabilitiesPorts>()(capabilitiesDeclaration, ({ "application-capabilities": application, network }) =>
  Effect.sync(() => {
    const combined: Capabilities = combineCapabilities(
      application,
      network,
      describeCapability(notify, sha256).contract,
    )
    return { instance: combined, capabilities: { "extension-foundation/host/capabilities": combined } }
  }),
)
