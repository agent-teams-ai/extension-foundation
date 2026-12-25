import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { InstanceFactoryContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import type { Running } from "../contracts/running.ts"

/** The one slot of `running`. */
export { InstanceFactoryContract }

export const RunningContract = defineContract<Running>()({ id: "extension-foundation/host/running", revision: 1 })

export interface RunningPorts extends CapabilitiesOf<typeof RunningContract | typeof InstanceFactoryContract> {}
