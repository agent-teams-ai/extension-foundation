import { group } from "@get-modular/effect"
import { rootLifetimeModule } from "./root-lifetime.module.ts"

export const rootLifetimeGroup = group("extension-foundation/host/root-lifetime", [
  rootLifetimeModule,
])
