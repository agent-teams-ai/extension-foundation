import { group } from "@get-modular/effect"
import { accessModule } from "./access.module.ts"

export const accessGroup = group("extension-foundation/host/access", [accessModule])
