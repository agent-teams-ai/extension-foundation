import type { FactoryDependencies } from "@get-modular/assembly"
import { createVersionPreparation } from "./version-preparation.ts"
import type { StateSets as CommandStateSets } from "../application/ports/updates.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import { nextGenerationId } from "../../installations/index.ts"
import type { Installations } from "../../installations/contracts/installations.ts"
import { newActivity } from "../adapters/activity.ts"
import { failures } from "./failures.ts"
import { pluginPorts } from "./plugin-ports.ts"
import type { CommandsPorts } from "./commands.contracts.ts"
import type { commandsDeclaration } from "./commands.declaration.ts"

export type Dependencies = FactoryDependencies<CommandsPorts, typeof commandsDeclaration>

/** The neighbours as the use cases take them, and the ports every plugin instance gets. */
export function wire(dependencies: Dependencies) {
  const { installations, running, actions, calls, diagnostics, packages, files, capabilities } = dependencies
  const { "plugin-states": states, "relation-graph": relations, "guarded-states": guarded } = dependencies
  const { access, settings, names, "permission-summary": summary } = dependencies
  const { grants, questions, history, rights } = dependencies
  const { "state-sets": ownedSets } = dependencies
  // One custody owner: settings, exact state cleanup, physical empty proof, ACK last.
  const stateSets: CommandStateSets = { stage: ownedSets.stage, pendingCleanup: ownedSets.pendingCleanup,
    cleanupRejected: (key, target) => ownedSets.cleanupRejected(key, target, witness => settings.discardReuse(witness)) }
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
  const { "place-choices": choices, "version-changes": versionChanges, "newer-versions": newerVersions } = dependencies
  return {
    custody: dependencies.custody,
    installations,
    operationExecution: running.switchStatus,
    choices,
    guarded,
    viewSources: { installations, running, revocation: grants.revocation,
      contracts: () => new Map(capabilities.list().map((entry) => [entry.id, entry.contract])),
      fail: (code: string, retry: CallFailed["retry"]) => new CallFailed({ code, retry }) },
    selection: { pending: installations.pending, observe: installations.observe, reserveAdmitted: installations.reserveAdmitted,
      completeAdmitted: installations.completeAdmitted, outcome: installations.outcome },
    technicalSelection: { observe: installations.observe, outcome: installations.outcome, resume: installations.resume,
      reject: (slot: Parameters<Installations["complete"]>[0], receipt: Extract<Parameters<Installations["complete"]>[1]["receipt"], { readonly status: "rejected" }>) => installations.complete(slot, { receipt }) },
    session: dependencies.session,
    versionPreparation: createVersionPreparation({ versionChanges,
      stateSets: ownedSets, newerVersions }),
    archive: dependencies.archive,
    stateSets,
    nextGeneration: nextGenerationId,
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
