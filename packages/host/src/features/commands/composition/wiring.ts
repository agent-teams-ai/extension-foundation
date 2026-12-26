import { newActivity } from "../adapters/activity.ts"
import type { Access } from "../../access/contracts/access.ts"
import type { Capabilities } from "../../access/contracts/capabilities.ts"
import type { Actions } from "../../actions/contracts/actions.ts"
import type { Calls } from "../../calls/contracts/calls.ts"
import type { Diagnostics } from "../../diagnostics/contracts/diagnostics.ts"
import type { Grants } from "../../grants/contracts/grants.ts"
import type { GuardedStates } from "../../guarded-states/contracts/guarded-states.ts"
import type { History } from "../../history/contracts/history.ts"
import type { Names } from "../../names/contracts/names.ts"
import type { PermissionSummary } from "../../permission-summary/contracts/permission-summary.ts"
import type { Questions } from "../../questions/contracts/questions.ts"
import type { Rights } from "../../rights/contracts/rights.ts"
import type { PluginSettings } from "../../settings/contracts/settings.ts"
import type { Installations } from "../../installations/contracts/installations.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Packages } from "../../packages/contracts/packages.ts"
import type { PluginFiles } from "../../plugin-instance/contracts/files.ts"
import type { RelationGraph } from "../../relation-graph/contracts/relation-graph.ts"
import type { Running } from "../../running/contracts/running.ts"
import { failures } from "./failures.ts"
import { pluginPorts } from "./plugin-ports.ts"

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
  readonly access: Access
  readonly "guarded-states": GuardedStates
  readonly settings: PluginSettings
  readonly grants: Grants
  readonly questions: Questions
  readonly history: History
  readonly rights: Rights
  readonly names: Names
  readonly "permission-summary": PermissionSummary
}

/** The neighbours as the use cases take them, and the ports every plugin instance gets. */
export function wire(dependencies: Dependencies) {
  const { installations, running, actions, calls, diagnostics, packages, files, capabilities } = dependencies
  const { "plugin-states": states, "relation-graph": relations, "guarded-states": guarded } = dependencies
  const { access, settings, names, "permission-summary": summary } = dependencies
  const { grants, questions, history, rights } = dependencies
  const portsOf = (area: string, rename: (id: string) => string) =>
    pluginPorts(area, { calls, states: guarded, settings }, rename)
  const neighbours = {
    running,
    portsOf,
    actions,
    calls,
    relations,
    diagnostics,
    access,
    names,
    summary,
  }
  return {
    installations,
    neighbours,
    sources: { installations, packages, capabilities },
    files,
    capabilities,
    data: states,
    permissions: { grants, questions, history, rights, settings },
    failures,
    newActivity,
  }
}

export type Wired = ReturnType<typeof wire>
