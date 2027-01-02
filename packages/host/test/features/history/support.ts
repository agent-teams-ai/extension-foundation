import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { DiagnosticEntry } from "../../../src/features/diagnostics/contracts/entry.ts"
import {
  DiagnosticsContract,
  HistoryContract,
  InstallationsContract,
  PluginHistoryContract,
} from "../../../src/features/history/composition/history.contracts.ts"
import type { HistoryPorts } from "../../../src/features/history/composition/history.contracts.ts"
import { historyGroup } from "../../../src/features/history/composition/history.group.ts"
import type { History, HistoryLine, PluginHistory, Started } from "../../../src/features/history/contracts/history.ts"
import { createMemoryHistory } from "../../../src/features/history/testing/memory-history.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"

/** How the store of the application answers an `append`. */
export type Fault = "none" | "fails" | "hangs"

export const world = (kept: PluginHistory = createMemoryHistory()) => {
  const seen = {
    fault: (_line: HistoryLine): Fault => "none",
    lines: [] as HistoryLine[],
    pruned: [] as Parameters<PluginHistory["prune"]>[0][],
    entries: [] as DiagnosticEntry[],
    installed: ["acme/a"],
    listFails: false,
    pruneHangs: false,
  }
  const store: PluginHistory = {
    append: (line) => {
      const fault = seen.fault(line)
      if (fault === "fails") {
        return Promise.reject(new Error("store down"))
      }
      if (fault === "hangs") {
        return new Promise<void>(() => {})
      }
      seen.lines.push(line)
      return kept.append(line)
    },
    query: (filter, limit) => kept.query(filter, limit),
    scan: (filter, limit) => kept.scan(filter, limit),
    prune: (rule) => {
      seen.pruned.push(rule)
      return seen.pruneHangs ? new Promise<void>(() => {}) : kept.prune(rule)
    },
  }
  const unused = () => Effect.die("unused")
  const installations: Installations = {
    pending: () => Effect.die("unexpected pending inventory"),
    observe: unused, reserve: unused, reserveAdmitted: unused, resume: unused, complete: unused, completeAdmitted: unused, outcome: unused,
    get: unused, manifest: unused, create: unused, save: unused, remove: unused, choices: unused, saveChoices: unused,
    list: () =>
      Effect.suspend(() =>
        seen.listFails
          ? Effect.die(new Error("no installations"))
          : Effect.succeed({
            items: seen.installed.map((plugin) => installationOf({
              key: { area: "team", plugin }, revision: 1, version: "1.0.0", digest: "d", source: "s", enabled: true,
              runsAs: { kind: "person" as const, id: "ann" },
            })),
            broken: ["bob/broken"],
          })),
  }
  const diagnostics = {
    record: (_area: string, entry: DiagnosticEntry) => Effect.sync(() => void seen.entries.push(entry)),
    list: () => Effect.succeed(seen.entries),
  }
  return { store, installations, diagnostics, seen }
}

export type World = ReturnType<typeof world>

const owner = { authority: "extension-foundation", path: ["host"] }
export const storeDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-history",
  implementationId: "extension-foundation/host/plugin-history/memory",
  owner, provides: [PluginHistoryContract.provide()], slots: [],
})
export const installationsDeclaration = declareModule({
  moduleId: "extension-foundation/host/installations",
  implementationId: "extension-foundation/host/installations/memory",
  owner, provides: [InstallationsContract.provide()], slots: [],
})
export const diagnosticsDeclaration = declareModule({
  moduleId: "extension-foundation/host/diagnostics",
  implementationId: "extension-foundation/host/diagnostics/memory",
  owner, provides: [DiagnosticsContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [HistoryContract.slot("history", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly history: History } }>()(
  "test/history/Roots",
) {}

export const prepareFeature = (given: World, store: Effect.Effect<void, Error> = Effect.void) => {
  const lines = implement<HistoryPorts>()(storeDeclaration, () =>
    Effect.map(store, () => ({ instance: given.store, capabilities: { [PluginHistoryContract.id]: given.store } })))
  const installed = implement<HistoryPorts>()(installationsDeclaration, () =>
    Effect.succeed({
      instance: given.installations,
      capabilities: { [InstallationsContract.id]: given.installations },
    }))
  const records = implement<HistoryPorts>()(diagnosticsDeclaration, () =>
    Effect.succeed({ instance: given.diagnostics, capabilities: { [DiagnosticsContract.id]: given.diagnostics } }))
  const root = implement<HistoryPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<HistoryPorts>().prepare({
    profileId: "extension-foundation/host/history/test",
    modules: [lines, installed, records, group("extension-foundation/host/test", [historyGroup, root])],
    roots: { feature: root },
  })
}

/** Runs the program over the module, inside one module lifetime, with the test clock. */
export const withHistory = async <A, E>(
  given: World,
  program: (history: History) => Effect.Effect<A, E>,
): Promise<A> => {
  const result = await prepareFeature(given)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.flatMap(Roots, ({ feature }) => program(feature.history)).pipe(
      Effect.provide(result.prepared.layer(Roots)),
      Effect.provide(TestClock.layer()),
    ),
  )
}

export const started = (activity: string, extra: Partial<Started> = {}): Started => ({
  area: "team", activity, root: activity, subject: { kind: "person", id: "ann" },
  caller: { plugin: "acme/a", version: "1.0.0", contribution: "acme/a/tab" },
  target: "app/cards.add", effect: "change", objects: [],
  ...extra,
})
