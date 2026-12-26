import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { Access } from "../contracts/access.ts"
import type { Capabilities } from "../contracts/capabilities.ts"
import type { Rights } from "../contracts/rights.ts"

export const AccessContract = defineContract<Access>()({ id: "extension-foundation/host/access", revision: 1 })
export const CapabilitiesContract = defineContract<Capabilities>()({ id: "extension-foundation/host/capabilities", revision: 1 })
export const RightsContract = defineContract<Rights>()({ id: "extension-foundation/host/rights", revision: 1 })

export interface AccessPorts extends CapabilitiesOf<typeof AccessContract> {}
