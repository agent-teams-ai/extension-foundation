import type { FactoryDependencies } from "@get-modular/assembly"
import type { CommandsPorts } from "./commands.contracts.ts"
import type { commandsDeclaration } from "./commands.declaration.ts"
import { newActivity } from "../adapters/activity.ts"
import { failures } from "./failures.ts"
import { pluginPorts } from "./plugin-ports.ts"

export type Dependencies = FactoryDependencies<CommandsPorts, typeof commandsDeclaration>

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
