import type { Json, JsonSchema, Manifest } from "@extension-foundation/core"
import { declareModule, input } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect, Layer, Logger } from "effect"
import { TestClock } from "effect/testing"
import type { AccessFacts, AccessRequest, Decision } from "../../../src/features/access/contracts/access.ts"
import type { CapabilityInfo } from "../../../src/features/access/contracts/capabilities.ts"
import {
  AccessContract,
  ActionsContract,
  ApplicationEventsContract,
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
  readonly handlers: Map<string, Handler>
  readonly journal: string[]
  readonly diagnostics: Entry[]
  readonly stopped: Set<string>
  readonly failed: Set<string>
  readonly store: Store
  readonly history: string[]
  historyDown: boolean
  readonly capabilities: CapabilityInfo[]
  readonly events: { readonly id: string; readonly data: JsonSchema }[]
  decide: (request: AccessRequest) => "allowed" | "denied" | "after-grant" | "undecided"
  readonly refreshed: { readonly area: string; readonly facts: AccessFacts }[]
}

export const world = (): World => ({
  handlers: new Map(),
  journal: [],
  diagnostics: [],
  stopped: new Set(),
  failed: new Set(),
  store: createStore(),
  history: [],
  historyDown: false,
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

const fakeRunning = (state: World): Running => ({
  start: () => Effect.void,
  stop: () => Effect.succeed({ complete: true, settled: true, debts: [] }),
  status: (key) => {
    if (state.failed.has(key.plugin)) {
      return "failed"
    }
    return state.stopped.has(key.plugin) ? "stopped" : "running"
  },
  invoke: (_key, contributionId, invocation, cause) =>
    Effect.suspend(() => {
      state.journal.push(`${contributionId} ${JSON.stringify(invocation.input)}`)
      const handler = state.handlers.get(contributionId)
      return handler === undefined
        ? Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))
        : handler(invocation, cause)
    }),
})

const owner = { authority: "extension-foundation", path: ["host"] }

const fakeHistory = (state: World): History => ({
  start: (line) =>
    Effect.suspend(() =>
      state.historyDown
        ? Effect.fail(new StorageFailed({ cause: "history" }))
        : Effect.sync(() => void state.history.push(`start ${line.target} ${line.effect}`)),
    ),
  finish: (_activity, { code }) => Effect.sync(() => (state.history.push(`finish ${code}`), { done: [] })),
  decided: () => Effect.void,
  activities: () => Effect.succeed([]),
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
        decide: (request: AccessRequest) => Effect.sync(() => decisionOf(state.decide(request))),
        visible: (_request: AccessRequest, rows: readonly unknown[]) => Effect.succeed(rows.map(() => true)),
        refresh: (area: string, facts: AccessFacts) => Effect.sync(() => void state.refreshed.push({ area, facts })),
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
    () => Effect.succeed({ instance: state.store, capabilities: { "extension-foundation/host/storage": state.store } }),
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
    modules: [running, access, diagnostics, storage, history, actionsGroup, root],
    inputs: { events: eventsInput },
    roots: { app: root },
  })
}

export const eventsValue = (events: World["events"]) => ({ "extension-foundation/host/application-events": events })

/** Runs the program over the composed module in one lifetime with a test clock. */
export const withActions = async <A, E>(
  state: World,
  program: (actions: Actions) => Effect.Effect<A, E>,
  log: (message: unknown) => void = () => {},
): Promise<A> => {
  const result = await prepareActions(state)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  const layer = result.prepared.layer(Feature, { inputs: { events: eventsValue(state.events) } })
  return Effect.runPromise(
    Effect.flatMap(Feature, ({ app }) => program(app.actions)).pipe(
      Effect.provide(Layer.provideMerge(layer, TestClock.layer())),
      Effect.scoped,
      Effect.provide(Logger.layer([Logger.make(({ message }) => log(message))])),
    ),
  )
}

export const active = (...manifests: readonly Manifest[]): readonly ActivePlugin[] =>
  manifests.map((manifest) => ({
    manifest,
    installation: {
      key: { area: "team", plugin: manifest.id },
      revision: 1,
      version: "1.0.0",
      digest: `sha256:${manifest.id}`,
      source: "file:x",
      enabled: true,
      runsAs: { kind: "person", id: "alice" },
    },
  }))

export const cause = (extra: Partial<Cause> = {}): Cause => ({
  activity: "activity-1",
  root: "root-1",
  depth: 0,
  deadline: 10_000,
  subject: { kind: "person", id: "alice" },
  ...extra,
})
