import { group } from "@get-modular/effect"
import { capabilitiesModule } from "./capabilities.module.ts"

export const capabilitiesGroup = group("extension-foundation/host/capabilities", [capabilitiesModule])
