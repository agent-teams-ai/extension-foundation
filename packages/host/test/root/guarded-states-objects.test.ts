import assert from "node:assert/strict"
import test from "node:test"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { AccessContract, GuardedStatesContract, RightsContract } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import type { GuardedStatesPorts } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { guardedStatesGroup } from "../../src/features/guarded-states/composition/guarded-states.group.ts"
import type { GuardedStates } from "../../src/features/guarded-states/contracts/guarded-states.ts"
import { InstallationsContract, PluginStorageContract } from "../../src/features/installations/composition/installations.contracts.ts"
import type { InstallationsPorts } from "../../src/features/installations/composition/installations.contracts.ts"
import { installationsGroup } from "../../src/features/installations/composition/installations.group.ts"
import type { Installations } from "../../src/features/installations/contracts/installations.ts"
import { createMemoryStorage } from "../../src/features/installations/testing/memory-storage.ts"
import type { RightsQuestion } from "../../src/features/rights/contracts/rights.ts"
import { installation, manifest, storageDeclaration } from "../features/installations/support.ts"

type Ports = GuardedStatesPorts & InstallationsPorts

const owner = { authority: "extension-foundation", path: ["host"] }
const rightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights", implementationId: "extension-foundation/host/rights/memory",
  owner, provides: [RightsContract.provide()], slots: [],
})
const accessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access", implementationId: "extension-foundation/host/access/memory",
  owner, provides: [AccessContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [],
  slots: [InstallationsContract.slot("installations", required()),
    GuardedStatesContract.slot("guarded", required())],
})

class Roots extends Context.Service<Roots, {
  readonly feature: { readonly installations: Installations; readonly guarded: GuardedStates }
}>()("test/guarded-states-objects/Roots") {}

const ann = { kind: "person" as const, id: "ann" }
const cause = { activity: "a1", root: "a1", depth: 0, deadline: 0, subject: ann }
const caller = { plugin: "bob/reader", version: "1.0.0", contribution: "bob/reader/show" }
const tally = { key: { area: "team", plugin: "acme/notes" }, state: "acme/notes/tally", subject: ann, itemKey: { id: "p1" } }

test("the rights are asked about the object that the states really name for a record", async () => {
  const asked: RightsQuestion[] = []
  let may = true
  const storage = createMemoryStorage()
  const stored = implement<Ports>()(storageDeclaration, () =>
    Effect.succeed({ instance: storage, capabilities: { [PluginStorageContract.id]: storage } }))
  const rights = {
    may: async (_subject: unknown, _area: string, questions: readonly RightsQuestion[]) => {
      asked.push(...questions)
      return questions.map(() => may)
    },
    containers: async () => [],
    background: async () => ann,
  }
  const access = {
    decide: () => Effect.succeed({ allowed: true as const, limits: [], objects: "every" as const }),
    visible: (_request: unknown, rows: readonly unknown[]) => Effect.succeed(rows.map(() => true)),
    refresh: () => Effect.void,
    setFlows: () => Effect.void,
  }
  const root = implement<Ports>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  const prepared = await effectFor<Ports>().prepare({
    profileId: "extension-foundation/host/guarded-states-objects/test",
    modules: [
      stored,
      implement<Ports>()(rightsDeclaration, () =>
        Effect.succeed({ instance: rights, capabilities: { [RightsContract.id]: rights } })),
      implement<Ports>()(accessDeclaration, () =>
        Effect.succeed({ instance: access, capabilities: { [AccessContract.id]: access } })),
      group("extension-foundation/host/test", [installationsGroup, guardedStatesGroup, root]),
    ],
    roots: { feature: root },
  })
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") {
    return
  }
  const program = Effect.gen(function* () {
    const { feature: { installations, guarded } } = yield* Roots
    yield* installations.create(installation("acme/notes"), manifest)
    yield* guarded.write(tally, { value: 3, activity: "a1" })
    const read = guarded.readForeign("team", caller, { state: tally.state, itemKey: tally.itemKey }, cause)
    assert.equal(yield* read, 3)
    may = false
    assert.equal((yield* Effect.flip(read)).code, "denied")
  })
  await Effect.runPromise(Effect.scoped(program).pipe(Effect.provide(prepared.prepared.layer(Roots))))
  assert.deepEqual(asked.at(-1)?.object, { type: "acme/thing", id: ["p1"] })
})
