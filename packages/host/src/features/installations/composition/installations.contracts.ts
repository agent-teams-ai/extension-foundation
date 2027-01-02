import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { InstallationSession } from "../contracts/selection.ts"
import type { InstallationCustody } from "../contracts/custody.ts"
import type { Archive } from "../contracts/archive.ts"
import type { StateSets } from "../contracts/state-sets.ts"
import type { Installations } from "../contracts/installations.ts"
import type { PluginStates } from "../contracts/plugin-states.ts"
import type { PluginStorage } from "../contracts/storage.ts"

export const InstallationsContract = defineContract<Installations>()({ id: "extension-foundation/host/installations", revision: 2 })
export const PluginStatesContract = defineContract<PluginStates>()({ id: "extension-foundation/host/plugin-states", revision: 2 })
export const PluginStorageContract = defineContract<PluginStorage>()({ id: "extension-foundation/host/storage", revision: 2 })

export const InstallationSessionContract = defineContract<InstallationSession>()({ id: "extension-foundation/host/installation-session", revision: 1 })
export const StateSetsContract = defineContract<StateSets>()({ id: "extension-foundation/host/state-sets", revision: 2 })
export const InstallationCustodyContract = defineContract<InstallationCustody>()({ id: "extension-foundation/host/installation-custody", revision: 1 })
export const ArchiveContract = defineContract<Archive>()({ id: "extension-foundation/host/archive", revision: 1 })

export type InstallationsContracts =
  typeof InstallationSessionContract | typeof InstallationsContract | typeof PluginStatesContract |
  typeof PluginStorageContract | typeof StateSetsContract | typeof ArchiveContract | typeof InstallationCustodyContract
export interface InstallationsPorts extends CapabilitiesOf<InstallationsContracts> {}
