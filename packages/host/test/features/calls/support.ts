import { createMemoryLifetime } from "../../../src/features/root-lifetime/testing/memory-lifetime.ts"
import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { Access, AccessRequest, CapabilityInfo, CapabilityOrigin, Decision } from "../../../src/features/access/index.ts"
import type { Actions } from "../../../src/features/actions/index.ts"
import {
  RootLifetimeContract,
  AccessContract,
  ActionsContract,
  CallsContract,
  CapabilitiesContract,
  HistoryContract,
} from "../../../src/features/calls/composition/calls.contracts.ts"
import type { CallsPorts } from "../../../src/features/calls/composition/calls.contracts.ts"
import { callsGroup } from "../../../src/features/calls/composition/calls.group.ts"
import type { Calls } from "../../../src/features/calls/index.ts"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import type { History, Started } from "../../../src/features/history/index.ts"
import type { ObjectId } from "../../../src/features/installations/index.ts"

export const operation = "acme/notes/add"
export const capability = "acme/projects.read"
const input: JsonSchema = { type: "object", properties: { text: { type: "string" } }, required: ["text"] }
const output: JsonSchema = { type: "integer" }

export interface Script {
  readonly wait?: () => Effect.Effect<boolean>
  readonly waitCurrent?: () => boolean
  readonly rootOpening?: () => Effect.Effect<void>
  readonly onRootRetired?: () => void
  readonly long?: boolean
  readonly output?: JsonSchema
  readonly decide?: (request: AccessRequest) => Effect.Effect<"allowed" | "denied" | "after-grant">
  /** The limits of an allowing decision. */
  readonly limits?: readonly Json[]
  readonly run?: (request: AccessRequest) => Effect.Effect<Json, CallFailed>
  readonly answer?: (input: Json, signal: AbortSignal) => Promise<Json>
  /** The effect of the operation; `change` when absent. */
  readonly effect?: EffectKind
  /** Capabilities beside the reading one. */
  readonly offered?: readonly CapabilityInfo[]
  /** What an allowing decision says about objects. */
  readonly objects?: "every" | readonly ObjectId[]
  readonly visible?: (rows: readonly ObjectId[]) => readonly boolean[]
}

export const neighbours = (script: Script = {}) => {
  const seen = {
    described: 0,
    decided: [] as AccessRequest[],
    ran: [] as AccessRequest[],
    answered: [] as Json[],
    origins: [] as CapabilityOrigin[],
    started: [] as Started[],
  }
  const history: History = {
    start: (line) => Effect.sync(() => void seen.started.push(line)),
    finish: () => Effect.succeed({ done: [] }),
    decided: () => Effect.void,
    activities: () => Effect.succeed({ activities: [], partial: false }),
  }
  const actions: Actions = {
    replacementEligible: () => false,
    prepareWait: () => ({ current: () => script.waitCurrent?.() ?? true, wait: Effect.suspend(() => script.wait?.() ?? Effect.succeed(true)) }),
    capture: (request) => ({ shape: { input: "{}", output: "{}" }, current: () => true, run: (executing) => Effect.suspend(() => actions.run(executing)), release: Effect.void }),
    close: Effect.succeed({ complete: true, settled: true, debts: [] }),
    prepare: () => ({ publish: Effect.die("unused") }),
    resume: () => Effect.void,
    items: () => [],
    emit: () => Effect.die("unused"),
    describe: (_area, target) => {
      seen.described += 1
      return target === operation ? { input, output: script.output ?? output, long: script.long ?? false, effect: script.effect ?? "change" } : undefined
    },
    run: (request) => {
      seen.ran.push(request)
      return script.run?.(request) ?? Effect.succeed(1)
    },
  }
  const decisionOf = (answer: "allowed" | "denied" | "after-grant"): Decision =>
    answer === "allowed"
      ? { allowed: true, limits: script.limits ?? [], objects: script.objects ?? "every" }
      : { allowed: false, retry: answer === "after-grant" ? "after-grant" : "never", reason: "fake" }
  const access: Access = {
    decide: (request) => {
      seen.decided.push(request)
      return Effect.map(script.decide?.(request) ?? Effect.succeed("allowed" as const), decisionOf)
    },
    visible: (_request, rows) => Effect.succeed(script.visible?.(rows) ?? rows.map(() => true)),
    refresh: () => Effect.void,
    setFlows: () => Effect.void,
  }
  const capabilities = {
    list: (): readonly CapabilityInfo[] =>
      [{ id: capability, effect: "read", input, output, contract: "c1" }, ...(script.offered ?? [])],
    run: (_id: string, value: Json, origin: CapabilityOrigin) => {
      seen.answered.push(value)
      seen.origins.push(origin)
      return script.answer?.(value, origin.signal) ?? Promise.resolve(1)
    },
  }
  return { actions, access, capabilities, history, seen, rootOpening: script.rootOpening, onRootRetired: script.onRootRetired }
}

const owner = { authority: "extension-foundation", path: ["host"] }
export const actionsDeclaration = declareModule({
  moduleId: "extension-foundation/host/actions", implementationId: "extension-foundation/host/actions/memory",
  owner, provides: [ActionsContract.provide()], slots: [],
})
export const accessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access", implementationId: "extension-foundation/host/access/memory",
  owner, provides: [AccessContract.provide()], slots: [],
})
export const capabilitiesDeclaration = declareModule({
  moduleId: "extension-foundation/host/capabilities", implementationId: "extension-foundation/host/capabilities/memory",
  owner, provides: [CapabilitiesContract.provide()], slots: [],
})
export const historyDeclaration = declareModule({
  moduleId: "extension-foundation/host/history", implementationId: "extension-foundation/host/history/memory",
  owner, provides: [HistoryContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [CallsContract.slot("calls", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly calls: Calls } }>()("test/Roots") {}

export const prepareFeature = (fakes: ReturnType<typeof neighbours>, access: Effect.Effect<void, Error> = Effect.void) => {
  const actions = implement<CallsPorts>()(actionsDeclaration, () =>
    Effect.succeed({ instance: fakes.actions, capabilities: { [ActionsContract.id]: fakes.actions } }))
  const decisions = implement<CallsPorts>()(accessDeclaration, () =>
    Effect.map(access, () => ({ instance: fakes.access, capabilities: { [AccessContract.id]: fakes.access } })))
  const host = implement<CallsPorts>()(capabilitiesDeclaration, () =>
    Effect.succeed({ instance: fakes.capabilities, capabilities: { [CapabilitiesContract.id]: fakes.capabilities } }))
  const history = implement<CallsPorts>()(historyDeclaration, () =>
    Effect.succeed({ instance: fakes.history, capabilities: { [HistoryContract.id]: fakes.history } }))
  const lifetime = implement<CallsPorts>()(declareModule({
    moduleId: "extension-foundation/host/root-lifetime",
    implementationId: "extension-foundation/host/root-lifetime/memory",
    owner, provides: [RootLifetimeContract.provide()], slots: [],
  }), () => Effect.map(createMemoryLifetime(), (value) => {
    const port = { ...value, open: (area: string, root: string) => Effect.andThen(
      Effect.suspend(() => fakes.rootOpening?.() ?? Effect.void), value.open(area, root)).pipe(Effect.map((lease) => {
        if (fakes.onRootRetired === undefined) {return lease}
        let count = 1
        const wrap = (inner: typeof lease): typeof lease => {
          let released = false
          return { identity: inner.identity, retain: () => {count += 1; return wrap(inner.retain())}, release: () => {
            if (!released) {released = true; inner.release(); count -= 1; if (count === 0) {fakes.onRootRetired?.()}}
          } }
        }
        return wrap(lease)
      })) }
    return { instance: port, capabilities: { "extension-foundation/host/root-lifetime": port } }
  }))
  const root = implement<CallsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<CallsPorts>().prepare({
    profileId: "extension-foundation/host/calls/test",
    modules: [actions, decisions, host, history, lifetime, group("extension-foundation/host/test", [callsGroup, root])],
    roots: { feature: root },
  })
}

/** Runs the program over the modules, inside one module lifetime, with the test clock. */
export const withCalls = async <A, E>(
  fakes: ReturnType<typeof neighbours>,
  program: (calls: Calls) => Effect.Effect<A, E>,
): Promise<A> => {
  const result = await prepareFeature(fakes)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.flatMap(Roots, ({ feature }) => program(feature.calls)).pipe(
      Effect.provide(result.prepared.layer(Roots)),
      Effect.provide(TestClock.layer()),
    ),
  )
}

export const request = (target: string = operation, extra: { readonly input?: Json; readonly depth?: number; readonly deadline?: number } = {}): AccessRequest => ({
  area: "team",
  target,
  input: extra.input ?? { text: "a" },
  cause: {
    activity: "a1",
    root: "a1",
    depth: extra.depth ?? 0,
    deadline: extra.deadline ?? 10_000,
    subject: { kind: "person", id: "alice" },
  },
})
