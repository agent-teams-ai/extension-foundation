import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import type { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import type { QuestionsContract } from "../../questions/composition/questions.contracts.ts"
import type { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"
import type { Access } from "../contracts/access.ts"
import type { Capabilities } from "../contracts/capabilities.ts"

// The neighbours the module is composed with, for its own tests and its declaration.
export { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
export { GrantsContract } from "../../grants/composition/grants.contracts.ts"
export { QuestionsContract } from "../../questions/composition/questions.contracts.ts"
export { RightsContract } from "../../rights/composition/rights.contracts.ts"
export { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"

export const AccessContract = defineContract<Access>()({ id: "extension-foundation/host/access", revision: 1 })
export const CapabilitiesContract = defineContract<Capabilities>()({ id: "extension-foundation/host/capabilities", revision: 1 })

export interface AccessPorts extends CapabilitiesOf<typeof AccessContract> {}

export interface AccessDecisionPorts extends CapabilitiesOf<
  | typeof AccessContract
  | typeof RightsContract
  | typeof GrantsContract
  | typeof QuestionsContract
  | typeof CapabilitiesContract
  | typeof PluginSettingsContract
  | typeof DiagnosticsContract
> {}
