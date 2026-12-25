import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { Diagnostics } from "../contracts/diagnostics.ts"

export const DiagnosticsContract = defineContract<Diagnostics>()({
  id: "extension-foundation/host/diagnostics",
  revision: 1,
})

export interface DiagnosticsPorts extends CapabilitiesOf<typeof DiagnosticsContract> {}
