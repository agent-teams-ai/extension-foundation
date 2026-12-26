import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import type { PermissionSummary } from "../contracts/permission-summary.ts"

// The neighbour the module is composed with, for its own tests and its declaration.
export { CapabilitiesContract } from "../../access/composition/access.contracts.ts"

export const PermissionSummaryContract = defineContract<PermissionSummary>()({
  id: "extension-foundation/host/permission-summary",
  revision: 1,
})

export interface PermissionSummaryPorts
  extends CapabilitiesOf<typeof PermissionSummaryContract | typeof CapabilitiesContract> {}
