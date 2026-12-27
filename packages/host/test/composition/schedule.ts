import { declareModule } from "@get-modular/assembly"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { schedule } from "../../src/features/running/index.ts"
import { ScheduleContract } from "../../src/features/running/composition/running.contracts.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"

export const scheduleDeclaration = declareModule({
  moduleId: "extension-foundation/host/schedule-source", implementationId: "extension-foundation/host/schedule-source/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [ScheduleContract.provide()], slots: [],
})
export const scheduleModule = implement<RunningPorts>()(scheduleDeclaration, () =>
  Effect.succeed({ instance: schedule, capabilities: { "extension-foundation/host/schedule-source": Object.freeze({ schedule }) } }))
