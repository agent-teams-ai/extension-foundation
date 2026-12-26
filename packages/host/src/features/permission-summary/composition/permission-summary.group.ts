import { group } from "@get-modular/effect"
import { permissionSummaryModule } from "./permission-summary.module.ts"

export const permissionSummaryGroup = group("extension-foundation/host/permission-summary", [permissionSummaryModule])
