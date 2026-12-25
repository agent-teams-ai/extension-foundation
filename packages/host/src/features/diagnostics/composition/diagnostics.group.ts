import { group } from "@get-modular/effect"
import { diagnosticsModule } from "./diagnostics.module.ts"

export const diagnosticsGroup = group("extension-foundation/host/diagnostics", [diagnosticsModule])
