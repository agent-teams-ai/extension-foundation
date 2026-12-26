import { group } from "@get-modular/effect"
import { accessModule, testAccessModule } from "./access.module.ts"

export const accessGroup = group("extension-foundation/host/access", [testAccessModule])

/** The permission decision. It takes the place of `accessGroup` when the root is wired to it. */
export const accessDecisionGroup = group("extension-foundation/host/access", [accessModule])
