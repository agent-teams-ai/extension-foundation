import { defineContract } from "@get-modular/assembly"
import type { InstanceFactory } from "../contracts/instance-factory.ts"
import type { PluginFiles } from "../contracts/files.ts"

export const InstanceFactoryContract = defineContract<InstanceFactory>()({ id: "extension-foundation/host/instance-factory", revision: 1 })
export const PluginFilesContract = defineContract<PluginFiles>()({ id: "extension-foundation/host/files", revision: 1 })
