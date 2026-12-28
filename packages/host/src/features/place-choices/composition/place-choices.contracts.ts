import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
import type { PlaceChoices } from "../contracts/place-choices.ts"
export { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
export const PlaceChoicesContract = defineContract<PlaceChoices>()({ id: "extension-foundation/host/place-choices", revision: 1 })
export interface PlaceChoicesPorts extends CapabilitiesOf<typeof PlaceChoicesContract | typeof PluginStorageContract> {}
