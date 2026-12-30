import { RootLifetimeContract } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
import type { RootLifetimeContracts } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
export { RootLifetimeContract }
import type { ApplicationCollections } from "../contracts/application-collections.ts"
import type { JsonSchema } from "@extension-foundation/core"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import type { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import type { HistoryContract } from "../../history/composition/history.contracts.ts"
import type { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
import type { RunningContract } from "../../running/composition/running.contracts.ts"
import type { Actions } from "../contracts/actions.ts"

// The neighbours the module is composed with, for its own tests and its declaration.
export { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
export { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
export { HistoryContract } from "../../history/composition/history.contracts.ts"
export { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
export { RunningContract } from "../../running/composition/running.contracts.ts"

export const ActionsContract = defineContract<Actions>()({ id: "extension-foundation/host/actions", revision: 7 })

/** The events of the application, given to the module as its input. */
export type ApplicationEvents = readonly { readonly id: string; readonly data: JsonSchema }[]
export const ApplicationEventsContract = defineContract<ApplicationEvents>()({
  id: "extension-foundation/host/application-events",
  revision: 1,
})

export const ApplicationCollectionsContract = defineContract<ApplicationCollections>()({ id: "extension-foundation/host/application-collections", revision: 1 })

export interface ActionsPorts extends CapabilitiesOf<RootLifetimeContracts>, CapabilitiesOf<
  | typeof ActionsContract
  | typeof ApplicationEventsContract
  | typeof ApplicationCollectionsContract
  | typeof RunningContract
  | typeof AccessContract
  | typeof CapabilitiesContract
  | typeof DiagnosticsContract
  | typeof PluginStorageContract
  | typeof HistoryContract
> {}

// Who answers each operation and what its code gets: other features read the same plan.
export { accessFacts } from "../domain/facts.ts"
export { planActions } from "../domain/participants.ts"
