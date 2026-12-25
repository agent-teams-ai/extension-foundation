import { group } from "@get-modular/effect"
import { installationsModule } from "./installations.module.ts"
import { pluginStatesModule } from "./plugin-states.module.ts"

export const installationsGroup = group("extension-foundation/host/installations", [
  installationsModule,
  pluginStatesModule,
])
