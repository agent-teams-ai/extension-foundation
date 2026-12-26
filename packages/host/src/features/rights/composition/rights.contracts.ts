import { defineContract } from "@get-modular/assembly"
import type { Rights } from "../contracts/rights.ts"

export const RightsContract = defineContract<Rights>()({ id: "extension-foundation/host/rights", revision: 1 })
