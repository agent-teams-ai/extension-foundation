import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import type { GrantsContracts } from "../../grants/composition/grants.contracts.ts"
import { InstallationSessionContract } from "../../installations/composition/installations.contracts.ts"
import type { InstallationsContracts } from "../../installations/composition/installations.contracts.ts"
import type { RootLifetime } from "../contracts/lifetime.ts"

export { GrantsContract, InstallationSessionContract }
export const RootLifetimeContract = defineContract<RootLifetime>()({ id: "extension-foundation/host/root-lifetime", revision: 4 })
export type RootLifetimeContracts = GrantsContracts | InstallationsContracts | typeof RootLifetimeContract
export interface RootLifetimePorts extends CapabilitiesOf<GrantsContracts>, CapabilitiesOf<InstallationsContracts>, CapabilitiesOf<typeof RootLifetimeContract> {}
