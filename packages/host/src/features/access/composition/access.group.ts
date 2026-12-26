import { group } from "@get-modular/effect"
import { testAccessModule } from "./access.module.ts"

export const accessGroup = group("extension-foundation/host/access", [testAccessModule])
