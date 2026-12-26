import { defineContract } from "@get-modular/assembly"
import type { PluginSettings, SecretStore } from "../contracts/settings.ts"

export const PluginSettingsContract = defineContract<PluginSettings>()({ id: "extension-foundation/host/settings", revision: 1 })
export const SecretStoreContract = defineContract<SecretStore>()({ id: "extension-foundation/host/secret-store", revision: 1 })
