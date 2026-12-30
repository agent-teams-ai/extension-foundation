import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { NewerVersions } from "../contracts/newer-versions.ts"
import { PackagesContract } from "../../packages/composition/packages.contracts.ts"
import { InstallationsContract } from "../../installations/composition/installations.contracts.ts"
export { PackagesContract, InstallationsContract }
export const NewerVersionsContract = defineContract<NewerVersions>()({ id: "extension-foundation/host/newer-versions", revision: 1 })
export interface NewerVersionsPorts extends CapabilitiesOf<typeof NewerVersionsContract | typeof PackagesContract | typeof InstallationsContract> {}
