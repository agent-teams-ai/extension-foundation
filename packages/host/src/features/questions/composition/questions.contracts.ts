import type { GrantsContract, GrantsContracts } from "../../grants/composition/grants.contracts.ts"
import type { InstallationSessionContract, InstallationsContracts, PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
export { InstallationSessionContract } from "../../installations/composition/installations.contracts.ts"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { HistoryContract } from "../../history/composition/history.contracts.ts"
import type { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { Questions } from "../contracts/questions.ts"

// The neighbours the module is composed with, for its own tests and its declaration.
export { GrantsContract } from "../../grants/composition/grants.contracts.ts"
export { HistoryContract } from "../../history/composition/history.contracts.ts"
export { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
export { RightsContract } from "../../rights/composition/rights.contracts.ts"

export const QuestionsContract = defineContract<Questions>()({ id: "extension-foundation/host/questions", revision: 2 })

export interface QuestionsPorts extends CapabilitiesOf<GrantsContracts>, CapabilitiesOf<InstallationsContracts>, CapabilitiesOf<
  | typeof InstallationSessionContract
  | typeof QuestionsContract
  | typeof PluginStorageContract
  | typeof GrantsContract
  | typeof RightsContract
  | typeof HistoryContract
> {}
