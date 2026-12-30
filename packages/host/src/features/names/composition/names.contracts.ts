import { ApplicationCollectionsContract } from "../../actions/composition/actions.contracts.ts"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import type { Names } from "../contracts/names.ts"

/** The slot of `names`. */
export { CapabilitiesContract, ApplicationCollectionsContract }

export const NamesContract = defineContract<Names>()({ id: "extension-foundation/host/names", revision: 2 })

export interface NamesPorts extends CapabilitiesOf<typeof NamesContract | typeof CapabilitiesContract | typeof ApplicationCollectionsContract> {}
