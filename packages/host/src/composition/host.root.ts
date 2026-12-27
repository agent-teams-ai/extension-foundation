import { effectFor, type EffectAssembly } from "@get-modular/effect"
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
import { capabilitiesGroup } from "../features/capabilities/composition/capabilities.group.ts"
import { grantsGroup } from "../features/grants/composition/grants.group.ts"
import { guardedStatesGroup } from "../features/guarded-states/composition/guarded-states.group.ts"
import { namesGroup } from "../features/names/composition/names.group.ts"
import { networkGroup } from "../features/network/composition/network.group.ts"
import { permissionSummaryGroup } from "../features/permission-summary/composition/permission-summary.group.ts"
import { questionsGroup } from "../features/questions/composition/questions.group.ts"
import { settingsGroup } from "../features/settings/composition/settings.group.ts"
import { hostInputs } from "./host.inputs.ts"
import type { HostPorts } from "./host.inputs.ts"
import { instancesGroup } from "./instances.group.ts"

export type { HostPorts } from "./host.inputs.ts"

export class HostRoots extends Context.Service<HostRoots, { readonly commands: Commands }>()(
  "extension-foundation/HostRoots",
) {}

/** The Host of one application: every module of the Host over the inputs of the application. */
export const prepareHost = (api: EffectAssembly<HostPorts> = effectFor<HostPorts>()) =>
  api.prepare({
    profileId: "extension-foundation/host",
    modules: [
      accessGroup, actionsGroup, callsGroup, capabilitiesGroup, commandsGroup, diagnosticsGroup, grantsGroup,
      guardedStatesGroup, historyGroup, installationsGroup, instancesGroup, namesGroup, networkGroup, packagesGroup,
      permissionSummaryGroup, questionsGroup, relationGraphGroup, runningGroup, settingsGroup,
    ],
    roots: { commands: commandsModule },
    inputs: hostInputs,
  })
