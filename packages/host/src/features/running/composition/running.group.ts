import { group } from "@get-modular/effect"
import { runningModule } from "./running.module.ts"
import { standInPluginHistoryModule, standInRightsModule } from "./stand-ins.module.ts"

export const runningGroup = group("extension-foundation/host/running", [
  runningModule,
  standInPluginHistoryModule,
  standInRightsModule,
])
