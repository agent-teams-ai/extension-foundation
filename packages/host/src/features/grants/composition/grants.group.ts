import { group } from "@get-modular/effect"
import { grantsModule } from "./grants.module.ts"

export const grantsGroup = group("extension-foundation/host/grants", [grantsModule])
