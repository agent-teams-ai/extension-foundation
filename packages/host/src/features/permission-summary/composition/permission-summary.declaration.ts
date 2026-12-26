import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { CapabilitiesContract, PermissionSummaryContract } from "./permission-summary.contracts.ts"

export const permissionSummaryDeclaration = declareModule({
  moduleId: "extension-foundation/host/permission-summary",
  implementationId: "extension-foundation/host/permission-summary/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PermissionSummaryContract.provide()],
  slots: [CapabilitiesContract.slot("capabilities", required())],
})
