import { group } from "@get-modular/effect"
import { pluginInstanceModule } from "./plugin-instance.module.ts"

export const pluginInstanceGroup = group("extension-foundation/host/plugin-instance", [pluginInstanceModule])
