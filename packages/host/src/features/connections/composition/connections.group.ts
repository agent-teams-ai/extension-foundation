import { group } from "@get-modular/effect"
import { connectionsModule } from "./connections.module.ts"

export const connectionsGroup = group("extension-foundation/host/connections", [
  connectionsModule,
])
