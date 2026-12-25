import type { Json, JsonSchema } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { AccessRequest } from "../../../src/features/access/contracts/access.ts"
import { AccessContract, CapabilitiesContract } from "../../../src/features/access/composition/access.contracts.ts"
import type { Actions } from "../../../src/features/actions/contracts/actions.ts"
import { ActionsContract } from "../../../src/features/actions/composition/actions.contracts.ts"
import { CallsContract } from "../../../src/features/calls/composition/calls.contracts.ts"
import type { CallsPorts } from "../../../src/features/calls/composition/calls.contracts.ts"
import { callsGroup } from "../../../src/features/calls/composition/calls.group.ts"
import type { Calls } from "../../../src/features/calls/contracts/calls.ts"
import { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"

export const operation = "acme/notes/add"
export const capability = "acme/projects.read"
const input: JsonSchema = { type: "object", properties: { text: { type: "string" } }, required: ["text"] }
const output: JsonSchema = { type: "integer" }

export interface Script {
  readonly long?: boolean
  readonly decide?: (request: AccessRequest) => Effect.Effect<"allowed" | "denied">
  readonly run?: (request: AccessRequest) => Effect.Effect<Json, CallFailed>
  readonly answer?: (input: Json, signal: AbortSignal) => Promise<Json>
}

export const neighbours = (script: Script = {}) => {
  const seen = {
    described: 0,
    decided: [] as AccessRequest[],
    ran: [] as AccessRequest[],
    answered: [] as Json[],
  }
  const actions: Actions = {
    refresh: () => Effect.die("unused"),
    items: () => [],
    emit: () => Effect.die("unused"),
    describe: (_area, target) => {
      seen.described += 1
      return target === operation ? { input, output, long: script.long ?? false } : undefined
    },
    run: (request) => {
      seen.ran.push(request)
      return script.run?.(request) ?? Effect.succeed(1)
    },
  }
  const access = {
    decide: (request: AccessRequest) => {
      seen.decided.push(request)
      return script.decide?.(request) ?? Effect.succeed("allowed" as const)
    },
  }
  const capabilities = {
    list: () => [{ id: capability, effect: "read" as const, input, output, contract: "c1" }],
    run: (_id: string, value: Json, origin: { readonly signal: AbortSignal }) => {
      seen.answered.push(value)
      return script.answer?.(value, origin.signal) ?? Promise.resolve(1)
    },
  }
  return { actions, access, capabilities, seen }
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
  const root = implement<CallsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<CallsPorts>().prepare({
    profileId: "extension-foundation/host/calls/test",
    modules: [actions, decisions, host, group("extension-foundation/host/test", [callsGroup, root])],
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
