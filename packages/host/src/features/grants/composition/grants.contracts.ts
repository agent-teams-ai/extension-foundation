import { defineContract } from "@get-modular/assembly"
import type { Grants } from "../contracts/grants.ts"

export const GrantsContract = defineContract<Grants>()({ id: "extension-foundation/host/grants", revision: 1 })
