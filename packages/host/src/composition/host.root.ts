import { hostModules } from "./host.modules.ts"
import { effectFor, type EffectAssembly } from "@get-modular/effect"
import { Context } from "effect"
import { commandsModule } from "../features/commands/composition/commands.module.ts"
import { connectionsModule } from "../features/connections/composition/connections.module.ts"
import type { Connections } from "../features/connections/contracts/connections.ts"
import type { AssetDelivery } from "../features/connections/index.ts"
import type { Commands } from "../features/commands/contracts/commands.ts"
import { hostInputs } from "./host.inputs.ts"
import type { HostPorts } from "./host.inputs.ts"

export type { HostPorts } from "./host.inputs.ts"

export class HostRoots extends Context.Service<HostRoots, { readonly commands: Commands; readonly connections: Connections<AssetDelivery> }>()(
  "extension-foundation/HostRoots",
) {}

/** The Host of one application: every module of the Host over the inputs of the application. */
export const prepareHost = (api: EffectAssembly<HostPorts> = effectFor<HostPorts>()) =>
  api.prepare({
    profileId: "extension-foundation/host",
    modules: hostModules,
    roots: { commands: commandsModule, connections: connectionsModule },
    inputs: hostInputs,
  })
