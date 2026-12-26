import type { Manifest, ManifestState } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect, Scope } from "effect"
import { TestClock } from "effect/testing"
import { AccessContract } from "../../../src/features/access/composition/access.contracts.ts"
import type { Access, AccessRequest, Decision } from "../../../src/features/access/contracts/access.ts"
import type { GuardedStatesPorts } from "../../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { GuardedStatesContract } from "../../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { guardedStatesGroup } from "../../../src/features/guarded-states/composition/guarded-states.group.ts"
import type { GuardedStates } from "../../../src/features/guarded-states/contracts/guarded-states.ts"
import { InstallationsContract, PluginStorageContract } from "../../../src/features/installations/composition/installations.contracts.ts"
import { installationsGroup } from "../../../src/features/installations/composition/installations.group.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { RightsContract } from "../../../src/features/rights/composition/rights.contracts.ts"
import type { Rights, RightsQuestion } from "../../../src/features/rights/contracts/rights.ts"

export const ann = { kind: "person" as const, id: "ann" }
export const cause = { activity: "a1", root: "a1", depth: 0, deadline: 0, subject: ann }
export const caller = { plugin: "bob/reader", version: "1.0.0", contribution: "bob/reader/show" }

const owner = { authority: "extension-foundation", path: ["host"] }
const input = (name: string, provides: Parameters<typeof declareModule>[0]["provides"]) =>
  declareModule({
    moduleId: `extension-foundation/host/${name}`,
    implementationId: `extension-foundation/host/${name}/memory`,
    owner,
    provides,
    slots: [],
  })
const storageDeclaration = input("storage", [PluginStorageContract.provide()])
const rightsDeclaration = input("rights", [RightsContract.provide()])
const accessDeclaration = input("access", [AccessContract.provide()])

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner,
  provides: [],
  slots: [InstallationsContract.slot("installations", required()), GuardedStatesContract.slot("guarded", required())],
})

export interface World {
  /** What the application answers; by default yes to every question. */
  may: (questions: readonly RightsQuestion[]) => Promise<readonly boolean[]>
  decide: (request: AccessRequest) => Decision
  readonly asked: RightsQuestion[]
  readonly requests: AccessRequest[]
}
export const world = (): World => ({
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

export class Roots extends Context.Service<
  Roots,
  { readonly feature: { readonly installations: Installations; readonly guarded: GuardedStates } }
>()("test/guarded-states/Roots") {}

export const prepareGuarded = (seen: World, storage: PluginStorage) => {
  const storageModule = implement<GuardedStatesPorts>()(storageDeclaration, () =>
    Effect.succeed({ instance: storage, capabilities: { [PluginStorageContract.id]: storage } }),
  )
  const rights = rightsOf(seen)
  const rightsModule = implement<GuardedStatesPorts>()(rightsDeclaration, () =>
    Effect.succeed({ instance: rights, capabilities: { [RightsContract.id]: rights } }),
  )
  const access = accessOf(seen)
  const accessModule = implement<GuardedStatesPorts>()(accessDeclaration, () =>
    Effect.succeed({ instance: access, capabilities: { [AccessContract.id]: access } }),
  )
  const root = implement<GuardedStatesPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<GuardedStatesPorts>().prepare({
    profileId: "extension-foundation/host/guarded-states/test",
    modules: [
      storageModule, rightsModule, accessModule,
      group("extension-foundation/host/test", [installationsGroup, guardedStatesGroup, root]),
    ],
    roots: { feature: root },
  })
}

const state = (id: string, change: Partial<ManifestState>): ManifestState => ({
  id,
  value: { type: "integer" },
  initial: 0,
  keep: "always",
  for: "person",
  allow: ["read"],
  ...change,
})
export const manifest: Manifest = {
  format: 1,
  id: "acme/notes",
  version: "1.0.0",
  title: "Notes",
  builtWith: "0.0.0",
  contributes: [],
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [
    state("acme/notes/mine", {}),
    state("acme/notes/tally", {
      for: "object",
      key: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      object: { type: "acme/project", id: ["id"] },
    }),
  ],
  settings: [],
  environment: [],
  files: [],
}

export const installation = {
  key: { area: "team", plugin: "acme/notes" },
  version: "1.0.0",
  digest: "sha256:notes",
  source: "file:x",
  enabled: true,
  runsAs: ann,
}
export const tally = (id: string) => ({
  key: installation.key,
  state: "acme/notes/tally",
  subject: ann,
  itemKey: { id },
})
export const mine = { key: installation.key, state: "acme/notes/mine", subject: ann }

/** Runs `body` against the real modules under a `TestClock`. */
export async function scenario<A, E>(
  seen: World,
  body: (guarded: GuardedStates) => Effect.Effect<A, E, Scope.Scope | TestClock.TestClock>,
): Promise<A> {
  const prepared = await prepareGuarded(seen, createMemoryStorage())
  if (prepared.status !== "prepared") {
    throw new Error(JSON.stringify(prepared))
  }
  const program = Effect.gen(function* () {
    const { feature } = yield* Roots
    yield* feature.installations.create(installation, manifest)
    return yield* body(feature.guarded)
  })
  return Effect.runPromise(
    Effect.scoped(program).pipe(Effect.provide(prepared.prepared.layer(Roots)), Effect.provide(TestClock.layer())),
  )
}
