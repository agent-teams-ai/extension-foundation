import type { AssetDelivery } from "../domain/asset.ts"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { CommandsContract } from "../../commands/composition/commands.contracts.ts"
import type { CommandsPorts } from "../../commands/composition/commands.contracts.ts"
import { QuestionsContract } from "../../questions/composition/questions.contracts.ts"
import type { QuestionsPorts } from "../../questions/composition/questions.contracts.ts"
import { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import type { GrantsPorts } from "../../grants/composition/grants.contracts.ts"
import { PlaceChoicesContract } from "../../place-choices/composition/place-choices.contracts.ts"
import type { PlaceChoicesPorts } from "../../place-choices/composition/place-choices.contracts.ts"
import type { Connections } from "../contracts/connections.ts"

export { CommandsContract, QuestionsContract, GrantsContract, PlaceChoicesContract }
export const ConnectionsContract = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 11 })
/** Neighbours still publish their complete manual maps; preserve those conflict checks. */
export interface ConnectionsPorts extends CommandsPorts, QuestionsPorts, GrantsPorts, PlaceChoicesPorts, CapabilitiesOf<typeof ConnectionsContract> {}
