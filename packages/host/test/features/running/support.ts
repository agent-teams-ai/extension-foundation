import type { Archive } from "../../../src/features/installations/contracts/archive.ts"
import { createInstallationTestFeature, type InstallationTestPorts } from "../../../src/features/installations/testing/feature.ts"
import { rootFixture } from "./root-fixture.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect, Exit, Layer, Scope } from "effect"
import { TestClock } from "effect/testing"
import type { Installation, PluginKey } from "../../../src/features/installations/index.ts"
import { StartFailed } from "../../../src/features/plugin-instance/index.ts"
import type { Cause, InstanceFactory, InstanceInvocation, PluginPorts } from "../../../src/features/plugin-instance/index.ts"
import {
  DiagnosticsContract,
  HistoryContract,
  InstanceFactoryContract,
  RightsContract,
  ScheduleContract,
} from "../../../src/features/running/composition/running.contracts.ts"
import type { RunningPorts } from "../../../src/features/running/composition/running.contracts.ts"
import { runningModule } from "../../../src/features/running/composition/running.module.ts"
import { schedule } from "../../../src/features/running/index.ts"
import type { Running } from "../../../src/features/running/contracts/running.ts"
import { declareModule } from "@get-modular/assembly"
import type { DiagnosticEntry } from "../../../src/features/diagnostics/contracts/entry.ts"
import type { History, Started } from "../../../src/features/history/contracts/history.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { Subject } from "../../../src/features/installations/contracts/subject.ts"
import type { Rights } from "../../../src/features/rights/contracts/rights.ts"
import type { Diagnostics } from "../../../src/features/diagnostics/contracts/diagnostics.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import type { RootLease, RootLifetime } from "../../../src/features/root-lifetime/contracts/lifetime.ts"
import { createRootLifetimeTestModule } from "../../../src/features/root-lifetime/testing/feature.ts"

export class Roots extends Context.Service<Roots, { readonly running: Running; readonly installations: Installations; readonly archive: Archive; readonly lifetimes: RootLifetime }>()("test/running/Roots") {}
export const lifetime: RootLease = { identity: Object.freeze({}), retain: () => lifetime, release: () => {} }

export const installation = (plugin = "acme/projects", area = "w1"): Installation => installationOf({
  key: { area, plugin },
  revision: 1,
  version: "1.0.0",
  digest: `sha256:${plugin}`,
  source: "test",
  enabled: true,
  runsAs: { kind: "person", id: "ann" },
})

export const manifest = (contributes: readonly ManifestContribution[] = []): Manifest => ({
  format: 1,
  id: "acme/projects",
  version: "1.0.0",
  title: "Projects",
  builtWith: "0.2.0",
  contributes,
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: [],
})

export const every = (value: string, id = "acme/projects/tick"): ManifestContribution => ({
  id,
  action: "add",
  target: "host/schedule",
  fields: { every: value },
  uses: [],
  file: "logic/tick.js",
})

export const key = (plugin = "acme/projects", area = "w1"): PluginKey => ({ area, plugin })

export const cause: Cause = { activity: "a1", root: "a1", depth: 0, deadline: Number.MAX_SAFE_INTEGER, subject: { kind: "person", id: "ann" } }

export const ports: PluginPorts = {
  call: () => Effect.die(new Error("unexpected call")),
  states: {
    invalidate: () => Effect.void,
    resolve: () => Effect.die(new Error("unexpected resolve")),
    read: () => Effect.die(new Error("unexpected read")),
    write: () => Effect.die(new Error("unexpected write")),
    watch: () => Effect.die(new Error("unexpected watch")),
    removeAll: () => Effect.die(new Error("unexpected removeAll")),
    objectOf: () => Effect.die(new Error("unexpected objectOf")),
    moveObject: () => Effect.die(new Error("unexpected moveObject")),
  },
  readForeign: () => Effect.die(new Error("unexpected readForeign")),
  settings: () => Effect.die(new Error("unexpected settings")),
}

export type Behaviour = (
  contribution: string,
  invocation: InstanceInvocation,
  cause: Cause,
  signal: AbortSignal,
  ports: PluginPorts,
  version: string,
) => Promise<unknown>

export interface World {
  readonly storage: PluginStorage
  acquired: number
  released: number
  /** Runs inside the build of an instance, after its resource is acquired. */
  building: (plugin: string) => Effect.Effect<void, StartFailed, Scope.Scope>
  behaviour: Behaviour
  /** Who background work runs as; by default the one who installed the plugin. */
  background: (installedBy: Subject) => Promise<Subject | undefined>
  /** The history cannot store the start of a run. */
  historyDown: boolean
  /** What the module asked, stored and reported. */
  readonly asked: string[]
  readonly started: Started[]
  readonly finished: { readonly activity: string; readonly code: string }[]
  readonly entries: DiagnosticEntry[]
}

export const world = (change: Partial<World> = {}): World => ({
  storage: createMemoryStorage(),
  acquired: 0,
  released: 0,
  building: () => Effect.void,
  behaviour: async (_contribution, invocation) => invocation.input ?? null,
  background: async (installedBy) => installedBy,
  historyDown: false,
  asked: [],
  started: [],
  finished: [],
  entries: [],
  ...change,
})

export const factoryOf = (seen: World): InstanceFactory => ({
  create: (value, _manifest, given) =>
    Effect.gen(function* () {
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          seen.acquired += 1
        }),
        () =>
          Effect.sync(() => {
            seen.released += 1
          }),
      )
      yield* seen.building(value.key.plugin)
      return {
        invoke: (contribution, invocation, why, signal) =>
          seen.behaviour(contribution, invocation, why, signal, given, value.version),
      }
    }),
})

const factoryDeclaration = declareModule({
  moduleId: "extension-foundation/host/instance-factory",
  implementationId: "extension-foundation/host/instance-factory/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [InstanceFactoryContract.provide()],
  slots: [],
})

const owner = { authority: "extension-foundation", path: ["host"] }
const rightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/memory",
  owner,
  provides: [RightsContract.provide()],
  slots: [],
})
const historyDeclaration = declareModule({
  moduleId: "extension-foundation/host/history",
  implementationId: "extension-foundation/host/history/memory",
  owner,
  provides: [HistoryContract.provide()],
  slots: [],
})
const diagnosticsDeclaration = declareModule({
  moduleId: "extension-foundation/host/diagnostics",
  implementationId: "extension-foundation/host/diagnostics/memory",
  owner,
  provides: [DiagnosticsContract.provide()],
  slots: [],
})

const scheduleDeclaration = declareModule({
  moduleId: "extension-foundation/host/schedule-source", implementationId: "extension-foundation/host/schedule-source/memory",
  owner, provides: [ScheduleContract.provide()], slots: [],
})

/** Borrowed in-memory ports of `running`, also used by native isolation. */
export const neighbourPorts = (seen: World) => {
  const rights: Rights = {
    may: async (_subject, _area, questions) => questions.map(() => true),
    containers: async () => [],
    background: (area, plugin, installedBy) => {
      seen.asked.push(`${area} ${plugin} ${installedBy.id}`)
      return seen.background(installedBy)
    },
  }
  const history: History = {
    start: (line) =>
      seen.historyDown
        ? Effect.fail(new StorageFailed({ cause: new Error("down") }))
        : Effect.sync(() => {
            seen.started.push(line)
          }),
    finish: (activity, result) =>
      Effect.sync(() => {
        seen.finished.push({ activity, code: result.code })
        return { done: [] }
      }),
    decided: () => Effect.void,
    activities: () => Effect.succeed({ activities: [], partial: false }),
  }
  const diagnostics: Diagnostics = {
    record: (_area, entry) =>
      Effect.sync(() => {
        seen.entries.push(entry)
      }),
    list: () => Effect.succeed(seen.entries),
  }
  return { rights, history, diagnostics, schedule: Object.freeze({ schedule }) }
}

/** In-memory neighbours of `running` beside the instance factory. */
export const neighboursOf = (seen: World) => {
  const { rights, history, diagnostics, schedule: ticks } = neighbourPorts(seen)
  return [
    implement<RunningPorts>()(scheduleDeclaration, () =>
      Effect.succeed({ instance: schedule, capabilities: { "extension-foundation/host/schedule-source": ticks } })),
    implement<RunningPorts>()(rightsDeclaration, () =>
      Effect.succeed({ instance: rights, capabilities: { [RightsContract.id]: rights } }),
    ),
    implement<RunningPorts>()(historyDeclaration, () =>
      Effect.succeed({ instance: history, capabilities: { [HistoryContract.id]: history } }),
    ),
    implement<RunningPorts>()(diagnosticsDeclaration, () =>
      Effect.succeed({ instance: diagnostics, capabilities: { [DiagnosticsContract.id]: diagnostics } }),
    ),
  ] as const
}

export const prepareRunning = (seen: World) => {
  const installations = createInstallationTestFeature(seen.storage)
  const rootLifetime = createRootLifetimeTestModule(Effect.sync(rootFixture))
  const factory = implement<RunningPorts>()(factoryDeclaration, () => {
    const built = factoryOf(seen)
    return Effect.succeed({ instance: built, capabilities: { [InstanceFactoryContract.id]: built } })
  })
  return effectFor<RunningPorts & InstallationTestPorts>().prepare({
    profileId: "test/running",
    modules: [runningModule, factory, ...installations.modules, rootLifetime, ...neighboursOf(seen)],
    roots: { running: runningModule, installations: installations.root, archive: installations.archive, lifetimes: rootLifetime },
  })
}

export interface Host {
  readonly running: Running
  readonly installations: Installations
  readonly archive: Archive
  readonly lifetimes: RootLifetime
  /** Closes the Scope of the `running` module. */
  readonly close: Effect.Effect<void>
}

/** Runs `body` against the real `running` module under a `TestClock`; the module Scope is closed at the end. */
export async function scenario<A, E>(seen: World, body: (host: Host) => Effect.Effect<A, E, TestClock.TestClock>): Promise<A> {
  const prepared = await prepareRunning(seen)
  if (prepared.status !== "prepared") {
    throw new Error("running does not compose")
  }
  const { layer } = prepared.prepared
  const program = Effect.gen(function* () {
    const scope = yield* Scope.make()
    const built = yield* Layer.build(layer(Roots)).pipe(Effect.provideService(Scope.Scope, scope))
    const host: Host = {
      running: Context.get(built, Roots).running,
      installations: Context.get(built, Roots).installations,
      archive: Context.get(built, Roots).archive,
      lifetimes: Context.get(built, Roots).lifetimes,
      close: Scope.close(scope, Exit.void),
    }
    return yield* body(host).pipe(Effect.ensuring(host.close))
  })
  return Effect.runPromise(Effect.scoped(program).pipe(Effect.provide(TestClock.layer())))
}

/** A barrier: `entered` resolves when code reaches it, `release` lets the code through. */
export function barrier() {
  const entered = Promise.withResolvers<void>()
  const open = Promise.withResolvers<void>()
  return {
    entered: Effect.promise(() => entered.promise),
    release: () => open.resolve(),
    wait: async () => {
      entered.resolve()
      await open.promise
    },
    block: Effect.suspend(() => {
      entered.resolve()
      return Effect.promise(() => open.promise)
    }),
  }
}

export const failed = (reason: StartFailed["reason"]) => (error: unknown) =>
  error instanceof StartFailed && error.reason === reason
