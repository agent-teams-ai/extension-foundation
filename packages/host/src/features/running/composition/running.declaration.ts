import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  DiagnosticsContract,
  HistoryContract,
  InstanceFactoryContract,
  RightsContract,
  RunningContract,
  ScheduleContract,
} from "./running.contracts.ts"

export const runningDeclaration = declareModule({
  moduleId: "extension-foundation/host/running",
  implementationId: "extension-foundation/host/running/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RunningContract.provide()],
  slots: [
    ScheduleContract.slot("schedule", required()),
    InstanceFactoryContract.slot("instance-factory", required()),
    RightsContract.slot("rights", required()),
    HistoryContract.slot("history", required()),
    DiagnosticsContract.slot("diagnostics", required()),
  ],
})
