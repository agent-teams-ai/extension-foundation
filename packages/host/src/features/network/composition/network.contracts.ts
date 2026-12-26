import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"
import type { Network } from "../contracts/network.ts"

// The neighbour the module is composed with, for its own tests and its declaration.
export { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"

export const NetworkContract = defineContract<Network>()({ id: "extension-foundation/host/network", revision: 1 })

/** The origins the application allows to be local or plain HTTP, given to the module as an input. */
export const NetworkAllowContract = defineContract<readonly string[]>()({ id: "extension-foundation/host/network-allow", revision: 1 })

export interface NetworkPorts extends CapabilitiesOf<
  | typeof NetworkContract
  | typeof NetworkAllowContract
  | typeof PluginSettingsContract
> {}
