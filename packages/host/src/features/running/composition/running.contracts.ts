import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { InstanceFactoryContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import type { Running } from "../contracts/running.ts"

export const RunningContract = defineContract<Running>()({ id: "extension-foundation/host/running", revision: 1 })

export interface RunningPorts extends CapabilitiesOf<typeof RunningContract | typeof InstanceFactoryContract> {}
