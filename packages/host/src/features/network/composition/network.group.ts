import { group } from "@get-modular/effect"
import { networkModule } from "./network.module.ts"

export const networkGroup = group("extension-foundation/host/network", [networkModule])
