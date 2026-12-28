import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
import type { Grants } from "../contracts/grants.ts"

// The neighbour the module is composed with, for its own tests and its declaration.
export { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"

export const GrantsContract = defineContract<Grants>()({ id: "extension-foundation/host/grants", revision: 4 })

export type GrantsContracts = typeof GrantsContract | typeof PluginStorageContract
export interface GrantsPorts extends CapabilitiesOf<GrantsContracts> {}
