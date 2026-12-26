import { effectFor } from "@get-modular/effect"
import { Context } from "effect"
import { accessGroup } from "../features/access/composition/access.group.ts"
import { actionsGroup } from "../features/actions/composition/actions.group.ts"
import { callsGroup } from "../features/calls/composition/calls.group.ts"
import { commandsGroup } from "../features/commands/composition/commands.group.ts"
import { commandsModule } from "../features/commands/composition/commands.module.ts"
import type { Commands } from "../features/commands/contracts/commands.ts"
import { diagnosticsGroup } from "../features/diagnostics/composition/diagnostics.group.ts"
import { historyGroup } from "../features/history/composition/history.group.ts"
import { installationsGroup } from "../features/installations/composition/installations.group.ts"
import { packagesGroup } from "../features/packages/composition/packages.group.ts"
import { relationGraphGroup } from "../features/relation-graph/composition/relation-graph.group.ts"
import { runningGroup } from "../features/running/composition/running.group.ts"
import { hostInputs } from "./host.inputs.ts"
import type { HostPorts } from "./host.inputs.ts"
import { instancesGroup } from "./instances.group.ts"

export type { HostPorts } from "./host.inputs.ts"

export class HostRoots extends Context.Service<HostRoots, { readonly commands: Commands }>()(
  "extension-foundation/HostRoots",
) {}

/** The Host of one application: every module of the Host over the inputs of the application. */
export const prepareHost = () =>
  effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host",
    modules: [
      accessGroup, actionsGroup, callsGroup, commandsGroup, diagnosticsGroup, historyGroup, installationsGroup,
      instancesGroup, packagesGroup, relationGraphGroup, runningGroup,
    ],
    roots: { commands: commandsModule },
    inputs: hostInputs,
  })
