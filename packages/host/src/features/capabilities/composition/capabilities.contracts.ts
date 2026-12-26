import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import type { NetworkContract } from "../../network/composition/network.contracts.ts"
import type { ApplicationCapabilities } from "../contracts/capabilities.ts"

// The contract the module provides and the neighbour it is composed with.
export { CapabilitiesContract } from "../../access/composition/access.contracts.ts"
export { NetworkContract } from "../../network/composition/network.contracts.ts"

export const ApplicationCapabilitiesContract = defineContract<ApplicationCapabilities>()({
  id: "extension-foundation/host/application-capabilities",
  revision: 1,
})

export interface CapabilitiesPorts extends CapabilitiesOf<
  | typeof CapabilitiesContract
  | typeof ApplicationCapabilitiesContract
  | typeof NetworkContract
> {}
