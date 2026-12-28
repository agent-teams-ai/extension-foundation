import type { RootLifetimeContracts } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { HistoryContract } from "../../history/composition/history.contracts.ts"
import { InstanceFactoryContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import type { Engine } from "../application/ports/instance.ts"
import type { Schedule } from "../contracts/schedule.ts"
import type { Running } from "../contracts/running.ts"
import { InstallationsContract, StateSetsContract } from "../../installations/composition/installations.contracts.ts"
import { RootLifetimeContract } from "../../root-lifetime/composition/root-lifetime.contracts.ts"

/** The slots of `running`. */
export { DiagnosticsContract, HistoryContract, InstanceFactoryContract, RightsContract, InstallationsContract, RootLifetimeContract, StateSetsContract }

export const RunningContract = defineContract<Running>()({ id: "extension-foundation/host/running", revision: 4 })

type Fits<Expected, Actual extends Expected> = Actual
/** Both directions fail compilation if the published shape and the inner scheduling port drift. */
export type SchedulePortParity = [Fits<Schedule, Engine<never>["schedule"]>, Fits<Engine<never>["schedule"], Schedule>]

export const ScheduleContract = defineContract<{ readonly schedule: Schedule }>()({ id: "extension-foundation/host/schedule-source", revision: 1 })

export interface RunningPorts
  extends CapabilitiesOf<RootLifetimeContracts>, CapabilitiesOf<
    | typeof RunningContract
    | typeof ScheduleContract
    | typeof InstanceFactoryContract
    | typeof RightsContract
    | typeof HistoryContract
    | typeof DiagnosticsContract
    | typeof InstallationsContract
    | typeof RootLifetimeContract
    | typeof StateSetsContract
  > {}
