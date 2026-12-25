import type { Manifest } from "@extension-foundation/core"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { Installation } from "../../installations/contracts/installations.ts"
import type { InstanceFactory, PluginPorts } from "../contracts/instance-factory.ts"
import type { PluginFiles } from "../contracts/files.ts"

export const InstanceFactoryContract = defineContract<InstanceFactory>()({ id: "extension-foundation/host/instance-factory", revision: 1 })
export const PluginFilesContract = defineContract<PluginFiles>()({ id: "extension-foundation/host/files", revision: 1 })
/** The inputs of one plugin instance, besides its files. */
export const InstallationContract = defineContract<Installation>()({ id: "extension-foundation/host/plugin-installation", revision: 1 })
export const ManifestContract = defineContract<Manifest>()({ id: "extension-foundation/host/plugin-manifest", revision: 1 })
export const PluginPortsContract = defineContract<PluginPorts>()({ id: "extension-foundation/host/plugin-ports", revision: 1 })

export interface PluginInstancePorts extends CapabilitiesOf<
  typeof InstallationContract | typeof ManifestContract | typeof PluginPortsContract | typeof PluginFilesContract
> {}
