import { group } from "@get-modular/effect"
import { namesModule } from "./names.module.ts"

export const namesGroup = group("extension-foundation/host/names", [namesModule])
