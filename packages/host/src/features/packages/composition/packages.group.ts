import { group } from "@get-modular/effect"
import { packagesModule } from "./packages.module.ts"

export const packagesGroup = group("extension-foundation/host/packages", [packagesModule])
