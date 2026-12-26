import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import { newActivity } from "../adapters/activity.ts"
import type { Capabilities } from "../../access/contracts/capabilities.ts"
import type { Actions } from "../../actions/contracts/actions.ts"
import type { Calls } from "../../calls/contracts/calls.ts"
import type { Diagnostics } from "../../diagnostics/contracts/diagnostics.ts"
import type { Installations } from "../../installations/contracts/installations.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Packages } from "../../packages/contracts/packages.ts"
import type { PluginFiles } from "../../plugin-instance/contracts/files.ts"
import type { RelationGraph } from "../../relation-graph/contracts/relation-graph.ts"
import type { Running } from "../../running/contracts/running.ts"
import { failures } from "./failures.ts"

export interface Dependencies {
  readonly installations: Installations
  readonly "plugin-states": PluginStates
  readonly running: Running
  readonly actions: Actions
  readonly calls: Calls
  readonly "relation-graph": RelationGraph
  readonly packages: Packages
  readonly diagnostics: Diagnostics
  readonly files: PluginFiles
  readonly capabilities: Capabilities
}

/** The neighbours as the use cases take them, and the ports every plugin instance gets. */
export function wire(dependencies: Dependencies) {
  const { installations, running, actions, calls, diagnostics, packages, files, capabilities } = dependencies
  const { "plugin-states": states, "relation-graph": relations } = dependencies
  const ports: PluginPorts = Object.freeze({
    call: (caller, target, input, cause) =>
      calls.call({ area: caller.area, target, input, caller: caller.plugin, cause }),
    states,
  } satisfies PluginPorts)
  const neighbours = {
    running,
    ports,
    actions,
    calls,
    relations,
    diagnostics,
  }
  return {
    installations,
    neighbours,
    sources: { installations, packages, capabilities },
    files,
    data: states,
    failures,
    newActivity,
  }
}

export type Wired = ReturnType<typeof wire>
