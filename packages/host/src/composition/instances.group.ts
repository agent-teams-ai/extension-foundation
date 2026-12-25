import { group } from "@get-modular/effect"
import { instanceFactoryModule } from "./instance-factory.module.ts"

export const instancesGroup = group("extension-foundation/host/instances", [instanceFactoryModule])
