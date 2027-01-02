import { createMemoryLifetime } from "../../../src/features/root-lifetime/testing/memory-lifetime.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import type { Json, JsonSchema, Manifest } from "@extension-foundation/core"
import { declareModule, input } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect, Layer, Logger } from "effect"
import { TestClock } from "effect/testing"
import type { AccessFacts, AccessRequest, Decision } from "../../../src/features/access/contracts/access.ts"
import type { CapabilityInfo } from "../../../src/features/access/contracts/capabilities.ts"
import {
  RootLifetimeContract,
  AccessContract,
  ActionsContract,
  ApplicationEventsContract,
  ApplicationCollectionsContract,
  CapabilitiesContract,
  DiagnosticsContract,
  HistoryContract,
  PluginStorageContract,
  RunningContract,
} from "../../../src/features/actions/composition/actions.contracts.ts"
import type { ActionsPorts } from "../../../src/features/actions/composition/actions.contracts.ts"
import { actionsGroup } from "../../../src/features/actions/composition/actions.group.ts"
import type { ActivePlugin, Actions } from "../../../src/features/actions/contracts/actions.ts"
import { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import type { Cause, Invocation } from "../../../src/features/plugin-instance/contracts/instance-factory.ts"
import type { History } from "../../../src/features/history/contracts/history.ts"
import type { Running } from "../../../src/features/running/contracts/running.ts"
import { createStore } from "./store.ts"
import type { Store } from "./store.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"

export type Handler = (invocation: Invocation, cause: Cause) => Effect.Effect<unknown, CallFailed>

export interface Entry {
  readonly code: string
  readonly contribution?: string
  readonly activity: string
  readonly detail?: Json
}

export interface World {
  beforeCapture?: () => void
  onRelease?: (plugin: string) => void
  authorityRevision: number
  readonly authorityByPlugin: Map<string, number>
  decideAsync?: (request: AccessRequest) => Effect.Effect<Decision>
  storageClosed?: () => void
  afterHistoryStart?: () => Effect.Effect<void>
  readonly handlers: Map<string, Handler>
  readonly journal: string[]
  readonly diagnostics: Entry[]
  readonly stopped: Set<string>
  readonly failed: Set<string>
  readonly uncapturable: Set<string>
  readonly captureThrows: Set<string>
  readonly store: Store
  readonly history: string[]
  historyDown: boolean
  refreshAccess: () => Effect.Effect<void>
  readonly capabilities: CapabilityInfo[]
  readonly events: { readonly id: string; readonly data: JsonSchema }[]
  decide: (request: AccessRequest) => "allowed" | "denied" | "after-grant" | "undecided"
  readonly refreshed: { readonly area: string; readonly facts: AccessFacts }[]
}

export const world = (): World => ({
  authorityRevision: 0,
  authorityByPlugin: new Map(),
  handlers: new Map(),
  journal: [],
  diagnostics: [],
  stopped: new Set(),
  failed: new Set(),
  uncapturable: new Set(),
  captureThrows: new Set(),
  store: createStore(),
  history: [],
  historyDown: false,
  refreshAccess: () => Effect.void,
  capabilities: [],
  events: [],
  decide: () => "allowed",
  refreshed: [],
})

const decisionOf = (answer: ReturnType<World["decide"]>): Decision => {
  if (answer === "allowed") {
    return { allowed: true, limits: [], objects: "every" }
  }
  if (answer === "undecided") {
    return { allowed: false, retry: "after-grant", reason: "storage" }
  }
  return { allowed: false, retry: answer === "after-grant" ? "after-grant" : "never", reason: "fake" }
}

const fakeRunning = (state: World): Running => {
  const capture: Running["capture"] = (_key) => {
    state.beforeCapture?.()
    if (state.captureThrows.has(_key.plugin)) throw new Error("capture failed")
    if (state.uncapturable.has(_key.plugin)) return undefined
    const handlers = new Map(state.handlers)
    const invoke = (...[contributionId, invocation, { cause, admitted }]: Parameters<NonNullable<ReturnType<Running["capture"]>>>) => Effect.suspend(() => {
      if (!admitted()) return Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))
      state.journal.push(`${contributionId} ${JSON.stringify(invocation.input)}`)
      const handler = handlers.get(contributionId)
      return handler === undefined
        ? Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))
        : handler(invocation, cause)
    })
    return Object.assign(invoke, { installationId: "test-installation", executionId: "test-execution", current: () => true, release: Effect.sync(() => state.onRelease?.(_key.plugin)) })
  }
  return {
    prepareWait: () => ({ current: () => true, wait: Effect.succeed(true) }),
    captureRetirement: () => { throw new Error("unexpected retirement capture") },
    captureInactive: () => { throw new Error("unexpected inactive capture") },
    hold: () => Effect.die("unexpected hold"),
    update: () => Effect.die("unexpected update"),
    switchStatus: () => { throw new Error("unexpected switch status") },
    reconcile: () => Effect.die("unexpected reconciliation"),
    observe: (key) => ({ executionId: "test-execution", current: () => !state.stopped.has(key.plugin) }),
    start: () => Effect.void,
    stop: () => Effect.succeed({ complete: true, settled: true, debts: [] }),
    status: (key) => state.failed.has(key.plugin) ? "failed" : state.stopped.has(key.plugin) ? "stopped" : "running",
    capture,
    invoke: (key, contribution, invocation, admission) => capture(key, { deadline: admission.cause.deadline })?.(contribution, invocation, admission)
      ?? Effect.fail(new CallFailed({ code: "unavailable", retry: "later" })),
  }
}

const owner = { authority: "extension-foundation", path: ["host"] }

const fakeHistory = (state: World): History => ({
  start: (line) =>
    Effect.suspend(() =>
      state.historyDown
        ? Effect.fail(new StorageFailed({ cause: "history" }))
        : Effect.andThen(Effect.sync(() => void state.history.push(`start ${line.target} ${line.effect}`)),
          state.afterHistoryStart?.() ?? Effect.void),
    ),
  finish: (_activity, { code }) => Effect.sync(() => (state.history.push(`finish ${code}`), { done: [] })),
  decided: () => Effect.void,
  activities: () => Effect.succeed({ activities: [], partial: false }),
})
const eventsInput = input<ActionsPorts>()(
  declareModule({
    moduleId: "extension-foundation/host/test-events",
    implementationId: "extension-foundation/host/test-events/input",
    owner,
    provides: [ApplicationEventsContract.provide()],
    slots: [],
  }),
)
const collectionsInput = input<ActionsPorts>()(declareModule({
  moduleId: "extension-foundation/host/test-collections", implementationId: "extension-foundation/host/test-collections/input",
  owner, provides: [ApplicationCollectionsContract.provide()], slots: [],
}))

/** Direct test callers use the same prepare/publication/resume order as area commands. */
export type TestActions = Actions & { readonly refresh: (...args: Parameters<Actions["prepare"]>) =>
  ReturnType<Actions["prepare"]>["publish"] }

export class Feature extends Context.Service<Feature, { readonly app: { readonly actions: Actions } }>()("test/Roots") {}

export const prepareActions = (state: World) => {
  const running = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/running",
      implementationId: "extension-foundation/host/running/memory",
      owner,
      provides: [RunningContract.provide()],
      slots: [],
    }),
    () => {
      const value = fakeRunning(state)
      return Effect.succeed({ instance: value, capabilities: { "extension-foundation/host/running": value } })
    },
  )
  const access = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/access",
      implementationId: "extension-foundation/host/access/memory",
      owner,
      provides: [AccessContract.provide(), CapabilitiesContract.provide()],
      slots: [],
    }),
    () => {
      const value = {
        authority: ({ plugin }: { readonly plugin: string }) => {
          const revision = state.authorityRevision
          const own = state.authorityByPlugin.get(plugin) ?? 0
          return () => state.authorityRevision === revision && (state.authorityByPlugin.get(plugin) ?? 0) === own
        },
        decide: (request: AccessRequest) => state.decideAsync?.(request) ?? Effect.sync(() => decisionOf(state.decide(request))),
        visible: (_request: AccessRequest, rows: readonly unknown[]) => Effect.succeed(rows.map(() => true)),
        refresh: (area: string, facts: AccessFacts) => Effect.andThen(state.refreshAccess(),
          Effect.sync(() => void state.refreshed.push({ area, facts }))),
        setFlows: () => Effect.void,
        list: () => state.capabilities,
        run: () => Promise.reject(new Error("not used")),
      }
      return Effect.succeed({
        instance: value,
        capabilities: { "extension-foundation/host/access": value, "extension-foundation/host/capabilities": value },
      })
    },
  )
  const diagnostics = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/diagnostics",
      implementationId: "extension-foundation/host/diagnostics/memory",
      owner,
      provides: [DiagnosticsContract.provide()],
      slots: [],
    }),
    () => {
      const value = {
        record: (_area: string, entry: Entry) => Effect.sync(() => void state.diagnostics.push(entry)),
        list: () => Effect.sync(() => [...state.diagnostics]),
      }
      return Effect.succeed({ instance: value, capabilities: { "extension-foundation/host/diagnostics": value } })
    },
  )
  const storage = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/storage",
      implementationId: "extension-foundation/host/storage/memory",
      owner,
      provides: [PluginStorageContract.provide()],
      slots: [],
    }),
    () => Effect.gen(function* () {
      yield* Effect.addFinalizer(() => Effect.sync(() => state.storageClosed?.()))
      return { instance: state.store, capabilities: { "extension-foundation/host/storage": state.store } }
    }),
  )
  const history = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/history",
      implementationId: "extension-foundation/host/history/memory",
      owner,
      provides: [HistoryContract.provide()],
      slots: [],
    }),
    () => {
      const value = fakeHistory(state)
      return Effect.succeed({ instance: value, capabilities: { "extension-foundation/host/history": value } })
    },
  )
  const lifetime = implement<ActionsPorts>()(declareModule({
    moduleId: "extension-foundation/host/root-lifetime",
    implementationId: "extension-foundation/host/root-lifetime/memory",
    owner, provides: [RootLifetimeContract.provide()], slots: [],
  }), () => Effect.map(createMemoryLifetime(), (value) => ({ instance: value,
    capabilities: { "extension-foundation/host/root-lifetime": value },
  })))
  const root = implement<ActionsPorts>()(
    declareModule({
      moduleId: "extension-foundation/host/test-root",
      implementationId: "extension-foundation/host/test-root/default",
      owner,
      provides: [],
      slots: [ActionsContract.slot("actions", required())],
    }),
    (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<ActionsPorts>().prepare({
    profileId: "extension-foundation/host/actions/test",
    modules: [running, access, diagnostics, storage, history, lifetime, actionsGroup, root],
    inputs: { events: eventsInput, collections: collectionsInput },
    roots: { app: root },
  })
}

export const eventsValue = (events: World["events"]) => ({ "extension-foundation/host/application-events": events })

/** Runs the program over the composed module in one lifetime with a test clock. */
export const withActions = async <A, E>(
  state: World,
  program: (actions: TestActions) => Effect.Effect<A, E>,
  log: (message: unknown) => void = () => {},
): Promise<A> => {
  const result = await prepareActions(state)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  const layer = result.prepared.layer(Feature, { inputs: { events: eventsValue(state.events), collections: { "extension-foundation/host/application-collections": [] } } })
  return Effect.runPromise(
    Effect.flatMap(Feature, ({ app }) => program({ ...app.actions,
      refresh: (area, installed, choices, idle) => Effect.suspend(() => app.actions.prepare(area, installed, choices, idle).publish)
        .pipe(Effect.tap(() => app.actions.resume(area))),
    })).pipe(
      Effect.provide(Layer.provideMerge(layer, TestClock.layer())),
      Effect.scoped,
      Effect.provide(Logger.layer([Logger.make(({ message }) => log(message))])),
    ),
  )
}

export const active = (...manifests: readonly Manifest[]): readonly ActivePlugin[] =>
  manifests.map((manifest) => ({
    manifest,
    installation: installationOf({
      key: { area: "team", plugin: manifest.id },
      revision: 1,
      version: "1.0.0",
      digest: `sha256:${manifest.id}`,
      source: "file:x",
      enabled: true,
      runsAs: { kind: "person", id: "alice" },
    }),
  }))

export const cause = (extra: Partial<Cause> = {}): Cause => ({
  activity: "activity-1",
  root: "root-1",
  depth: 0,
  deadline: 10_000,
  subject: { kind: "person", id: "alice" },
  ...extra,
})
