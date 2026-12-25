import { defineContract } from "@get-modular/assembly"
import type { Installations } from "../contracts/installations.ts"
import type { PluginStates } from "../contracts/plugin-states.ts"
import type { PluginStorage } from "../contracts/storage.ts"

export const InstallationsContract = defineContract<Installations>()({ id: "extension-foundation/host/installations", revision: 1 })
export const PluginStatesContract = defineContract<PluginStates>()({ id: "extension-foundation/host/plugin-states", revision: 1 })
export const PluginStorageContract = defineContract<PluginStorage>()({ id: "extension-foundation/host/storage", revision: 1 })
