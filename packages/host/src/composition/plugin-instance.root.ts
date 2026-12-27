import { effectFor, input, type EffectAssembly } from "@get-modular/effect"
import { Context } from "effect"
import type { PluginInstancePorts } from "../features/plugin-instance/composition/plugin-instance.contracts.ts"
import {
  filesInputDeclaration,
  installationInputDeclaration,
  manifestInputDeclaration,
  portsInputDeclaration,
} from "../features/plugin-instance/composition/plugin-instance.declaration.ts"
import { pluginInstanceGroup } from "../features/plugin-instance/composition/plugin-instance.group.ts"
import { pluginInstanceModule } from "../features/plugin-instance/composition/plugin-instance.module.ts"
import type { PluginInstance } from "../features/plugin-instance/contracts/instance-factory.ts"

export class InstanceRoots extends Context.Service<InstanceRoots, { readonly instance: PluginInstance }>()(
  "extension-foundation/PluginInstanceRoots",
) {}

/** The second, inner root: one plugin instance over its four inputs. */
export const preparePluginInstance = (api: EffectAssembly<PluginInstancePorts> = effectFor<PluginInstancePorts>()) =>
  api.prepare({
    profileId: "extension-foundation/plugin-instance",
    modules: [pluginInstanceGroup],
    roots: { instance: pluginInstanceModule },
    inputs: {
      installation: input<PluginInstancePorts>()(installationInputDeclaration),
      manifest: input<PluginInstancePorts>()(manifestInputDeclaration),
      ports: input<PluginInstancePorts>()(portsInputDeclaration),
      files: input<PluginInstancePorts>()(filesInputDeclaration),
    },
  })
