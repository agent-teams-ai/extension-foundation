import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { StateSetsContract } from "../../installations/composition/installations.contracts.ts"
import { PluginFilesContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import type { VersionChanges } from "../contracts/version-changes.ts"

export { StateSetsContract, PluginFilesContract }
export const VersionChangesContract = defineContract<VersionChanges>()({ id: "extension-foundation/host/version-changes", revision: 2 })
export type VersionChangesContracts = typeof VersionChangesContract | typeof StateSetsContract | typeof PluginFilesContract
export interface VersionChangesPorts extends CapabilitiesOf<typeof VersionChangesContract>,
  CapabilitiesOf<typeof StateSetsContract>, CapabilitiesOf<typeof PluginFilesContract> {}
