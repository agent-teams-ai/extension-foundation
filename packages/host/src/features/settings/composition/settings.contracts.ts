import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { InstallationsContract, PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
import type { PluginSettings, SecretStore } from "../contracts/settings.ts"

/** The slots of `settings`. */
export { InstallationsContract, PluginStorageContract }

export const PluginSettingsContract = defineContract<PluginSettings>()({ id: "extension-foundation/host/settings", revision: 1 })
export const SecretStoreContract = defineContract<SecretStore>()({ id: "extension-foundation/host/secret-store", revision: 1 })

export interface SettingsPorts extends CapabilitiesOf<
  | typeof PluginSettingsContract
  | typeof SecretStoreContract
  | typeof PluginStorageContract
  | typeof InstallationsContract
> {}
