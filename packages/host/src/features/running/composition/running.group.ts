import { group } from "@get-modular/effect"
import { runningModule } from "./running.module.ts"

export const runningGroup = group("extension-foundation/host/running", [
  runningModule,
])
