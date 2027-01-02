import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect, Scope } from "effect"
import { TestClock } from "effect/testing"
import type { Access, AccessRequest, Decision } from "../../../src/features/access/contracts/access.ts"
import {
  AccessContract,
  GrantsContract,
  GuardedStatesContract,
  PluginStatesContract,
  RightsContract,
} from "../../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import type { GuardedStatesPorts } from "../../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { guardedStatesGroup } from "../../../src/features/guarded-states/composition/guarded-states.group.ts"
import type { Grants } from "../../../src/features/grants/contracts/grants.ts"
import type { GuardedStates } from "../../../src/features/guarded-states/contracts/guarded-states.ts"
import { InvalidValue } from "../../../src/features/installations/contracts/errors.ts"
import type { ObjectId } from "../../../src/features/installations/contracts/object.ts"
import type { PluginStates, StateRef, StateValue } from "../../../src/features/installations/contracts/plugin-states.ts"
import type { Rights, RightsQuestion } from "../../../src/features/rights/contracts/rights.ts"

/** Everything that the composition of this test names. */
type Ports = GuardedStatesPorts

export const ann = { kind: "person" as const, id: "ann" }
export const cause = { activity: "a1", root: "a1", depth: 0, deadline: 0, subject: ann }
export const caller = { plugin: "bob/reader", version: "1.0.0", contribution: "bob/reader/show" }

const owner = { authority: "extension-foundation", path: ["host"] }
const statesDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-states",
  implementationId: "extension-foundation/host/plugin-states/memory",
  owner,
  provides: [PluginStatesContract.provide()],
  slots: [],
})
const rightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/memory",
  owner,
  provides: [RightsContract.provide()],
  slots: [],
})
const accessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access",
  implementationId: "extension-foundation/host/access/memory",
  owner,
  provides: [AccessContract.provide()],
  slots: [],
})

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner,
  provides: [],
  slots: [GuardedStatesContract.slot("guarded", required())],
})

export interface World {
  installation: { readonly installationId: string; readonly generationId: string; readonly data: string }
  mappedObject?: ObjectId
  beforeRead?: () => Effect.Effect<void>
  /** What the application answers; by default yes to every question. */
  may: (questions: readonly RightsQuestion[]) => Promise<readonly boolean[]>
  decide: (request: AccessRequest) => Decision
  readonly asked: RightsQuestion[]
  readonly requests: AccessRequest[]
}
export const world = (): World => ({
  installation: { installationId: "test-installation", generationId: "test-generation", data: "test-data" },
  may: async (questions) => questions.map(() => true),
  decide: () => ({ allowed: true, limits: [], objects: "every" }),
  asked: [],
  requests: [],
})

const rightsOf = (seen: World): Rights => ({
  may: (_subject, _area, questions) => {
    seen.asked.push(...questions)
    return seen.may(questions)
  },
  containers: async () => [],
  background: async (_area, _plugin, by) => by,
})
const accessOf = (seen: World): Access => ({
  decide: (request) =>
    Effect.sync(() => {
      seen.requests.push(request)
      return seen.decide(request)
    }),
  visible: (_request, rows) => Effect.succeed(rows.map(() => true)),
  refresh: () => Effect.void,
  setFlows: () => Effect.void,
})

/** In-memory neighbour: counters by plugin, state and key; `acme/notes/tally` belongs to a project. */
export const memoryStates = (seen = world()): PluginStates => {
  const values = new Map<string, StateValue>()
  const listeners = new Map<string, Set<() => void>>()
  const keyOf = (ref: StateRef) => JSON.stringify([ref.key, ref.state, ref.itemKey ?? null])
  const known = (ref: StateRef): Effect.Effect<string, InvalidValue> =>
    (ref.state === "acme/notes/mine" || ref.state === "acme/notes/tally") && (ref.installation === undefined ||
      (ref.installation.installationId === seen.installation.installationId && ref.installation.generationId === seen.installation.generationId &&
        ref.installation.data === seen.installation.data))
      ? Effect.succeed(keyOf(ref))
      : Effect.fail(new InvalidValue({ target: ref.state, problems: ["unknown state"] }))
  const current = (key: string): StateValue => values.get(key) ?? { revision: 0, value: 0, activity: undefined }
  return {
    invalidate: () => Effect.void,
    resolve: (ref) => Effect.map(known(ref), () => ({ ref: { ...ref, installation: { ...seen.installation } },
      ...(ref.state === "acme/notes/tally" ? { object: seen.mappedObject ?? { type: "acme/project", id: [String((ref.itemKey as { id: string }).id)] } } : {}),
    })),
    read: (ref) => Effect.flatMap(known(ref), (key) => {
      const snapshot = current(key)
      return Effect.as(Effect.suspend(() => seen.beforeRead?.() ?? Effect.void), snapshot)
    }),
    write: (ref, change) =>
      Effect.gen(function* () {
        const key = yield* known(ref)
        if (change.authorize !== undefined) yield* change.authorize()
        const next = { revision: current(key).revision + 1, value: change.value, activity: change.activity }
        values.set(key, next)
        for (const listener of listeners.get(key) ?? []) {
          listener()
        }
        return next
      }),
    watch: (ref, listener) =>
      Effect.gen(function* () {
        const key = yield* known(ref)
        const set = listeners.get(key) ?? new Set()
        listeners.set(key, set)
        yield* Effect.acquireRelease(
          Effect.sync(() => void set.add(listener)),
          () => Effect.sync(() => void set.delete(listener)),
        )
        return { read: () => current(key) }
      }),
    removeAll: () => Effect.void,
    objectOf: (ref) =>
      Effect.sync(() =>
        ref.state === "acme/notes/tally"
          ? { type: "acme/project", id: [String((ref.itemKey as { id: string }).id)] }
          : void 0,
      ),
    moveObject: () => Effect.void,
  }
}

export class Roots extends Context.Service<Roots, { readonly feature: { readonly guarded: GuardedStates } }>()(
  "test/guarded-states/Roots",
) {}

export const prepareGuarded = (seen: World) => {
  const states = memoryStates(seen)
  const statesModule = implement<Ports>()(statesDeclaration, () =>
    Effect.succeed({ instance: states, capabilities: { [PluginStatesContract.id]: states } }),
  )
  const rights = rightsOf(seen)
  const rightsModule = implement<Ports>()(rightsDeclaration, () =>
    Effect.succeed({ instance: rights, capabilities: { [RightsContract.id]: rights } }),
  )
  const access = accessOf(seen)
  const accessModule = implement<Ports>()(accessDeclaration, () =>
    Effect.succeed({ instance: access, capabilities: { [AccessContract.id]: access } }),
  )
  const listeners = new Set<() => void>()
  const unused = () => Effect.die("unexpected grant mutation in a guarded-state unit fixture")
  const grants: Grants = {
    revocation: () => 0, authority: () => Object.assign(() => true, { use: () => Effect.succeed(true) }),
    changes: (_area, listener) => Effect.acquireRelease(Effect.sync(() => { listeners.add(listener) }), () => Effect.sync(() => { listeners.delete(listener) })),
    of: unused, add: unused, use: unused, revoke: unused, trust: unused, removeAll: unused, moveObject: unused,
    recoverClaims: unused, retireClaim: unused, retireRoot: unused, recoverRoots: unused,
  }
  const grantsDeclaration = declareModule({ moduleId: "extension-foundation/host/grants", implementationId: "extension-foundation/host/grants/memory", owner, provides: [GrantsContract.provide()], slots: [] })
  const grantsModule = implement<Ports>()(grantsDeclaration, () => Effect.succeed({ instance: grants, capabilities: { "extension-foundation/host/grants": grants } }))
  const root = implement<Ports>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<Ports>().prepare({
    profileId: "extension-foundation/host/guarded-states/test",
    modules: [
      grantsModule, statesModule, rightsModule, accessModule,
      group("extension-foundation/host/test", [guardedStatesGroup, root]),
    ],
    roots: { feature: root },
  })
}

export const installationKey = { area: "team", plugin: "acme/notes" }
export const tally = (id: string) => ({ installation: { installationId: "test-installation", generationId: "test-generation", data: "test-data" }, key: installationKey, state: "acme/notes/tally", subject: ann, itemKey: { id } })
export const mine = { installation: { installationId: "test-installation", generationId: "test-generation", data: "test-data" }, key: installationKey, state: "acme/notes/mine", subject: ann }

/** Runs `body` against the real module under a `TestClock`. */
export async function scenario<A, E>(
  seen: World,
  body: (guarded: GuardedStates) => Effect.Effect<A, E, Scope.Scope | TestClock.TestClock>,
): Promise<A> {
  const prepared = await prepareGuarded(seen)
  if (prepared.status !== "prepared") {
    throw new Error(JSON.stringify(prepared))
  }
  const program = Effect.flatMap(Roots, ({ feature }) => body(feature.guarded))
  return Effect.runPromise(
    Effect.scoped(program).pipe(Effect.provide(prepared.prepared.layer(Roots)), Effect.provide(TestClock.layer())),
  )
}
