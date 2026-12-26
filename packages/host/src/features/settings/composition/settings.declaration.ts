import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  InstallationsContract,
  PluginSettingsContract,
  PluginStorageContract,
  SecretStoreContract,
} from "./settings.contracts.ts"

export const settingsDeclaration = declareModule({
  moduleId: "extension-foundation/host/settings",
  implementationId: "extension-foundation/host/settings/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginSettingsContract.provide()],
  slots: [
    PluginStorageContract.slot("storage", required()),
    SecretStoreContract.slot("secret-store", required()),
    InstallationsContract.slot("installations", required()),
  ],
})
