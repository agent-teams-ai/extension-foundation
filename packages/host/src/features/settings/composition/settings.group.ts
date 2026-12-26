import { group } from "@get-modular/effect"
import { settingsModule } from "./settings.module.ts"

export const settingsGroup = group("extension-foundation/host/settings", [settingsModule])
