import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { InstallationsContract, PluginStorageContract, InstallationCustodyContract, ArchiveContract } from "../../installations/composition/installations.contracts.ts"
import type { PluginSettings, SecretStore } from "../contracts/settings.ts"

/** The slots of `settings`. */
export { InstallationsContract, PluginStorageContract, InstallationCustodyContract, ArchiveContract }

export const PluginSettingsContract = defineContract<PluginSettings>()({ id: "extension-foundation/host/settings", revision: 4 })
export const SecretStoreContract = defineContract<SecretStore>()({ id: "extension-foundation/host/secret-store", revision: 2 })

export interface SettingsPorts extends CapabilitiesOf<
  | typeof PluginSettingsContract
  | typeof SecretStoreContract
  | typeof PluginStorageContract
  | typeof InstallationCustodyContract
  | typeof ArchiveContract
  | typeof InstallationsContract
> {}
