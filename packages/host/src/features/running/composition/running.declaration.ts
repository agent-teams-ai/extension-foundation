import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { InstanceFactoryContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import { RunningContract } from "./running.contracts.ts"

export const runningDeclaration = declareModule({
  moduleId: "extension-foundation/host/running",
  implementationId: "extension-foundation/host/running/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RunningContract.provide()],
  slots: [InstanceFactoryContract.slot("instance-factory", required())],
})
