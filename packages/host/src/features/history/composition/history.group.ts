import { group } from "@get-modular/effect"
import { historyModule } from "./history.module.ts"

export const historyGroup = group("extension-foundation/host/history", [historyModule])
