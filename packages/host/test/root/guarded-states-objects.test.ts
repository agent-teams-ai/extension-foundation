import assert from "node:assert/strict"
import test from "node:test"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect, Fiber } from "effect"
import { AccessContract, GuardedStatesContract, RightsContract } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import type { GuardedStatesPorts } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { grantsGroup } from "../../src/features/grants/composition/grants.group.ts"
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
  const memory = createMemoryStorage()
  let beforeStateRead: (() => Promise<void>) | undefined
  const storage: typeof memory = { ...memory, read: async (kind, key) => {
    const record = await memory.read(kind, key)
    if (kind === "state") { await beforeStateRead?.() }
    return record
  } }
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
      group("extension-foundation/host/test", [installationsGroup, grantsGroup, guardedStatesGroup, root]),
    ],
    roots: { feature: root },
  })
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") {
    return
  }
  const program = Effect.gen(function* () {
    const { feature: { installations, guarded } } = yield* Roots
    const created = yield* installations.create(installation("acme/notes"), manifest)
    const bound = { ...tally, installation: { installationId: created.installationId, generationId: created.generationId, data: created.data } }
    yield* guarded.write(bound, { value: 3, activity: "a1" })
    const read = guarded.readForeign("team", caller, { state: tally.state, itemKey: tally.itemKey }, cause)
    const ownRead = guarded.read(bound)
    assert.equal((yield* ownRead).value, 3)
    assert.equal(yield* read, 3)
    const records = yield* Effect.promise(() => storage.list("state", { from: "", to: "~" }))
    assert.equal(records.length, 1)
    const record = records.at(0)
    assert.ok(record)
    const corrupted = yield* Effect.promise(() => storage.save({ kind: "state", key: record.key, value: { broken: true }, expected: record.revision }))
    assert.equal(corrupted.saved, true)
    assert.equal((yield* Effect.flip(ownRead))._tag, "StateCorrupt")
    const unreadable = yield* Effect.flip(read)
    assert.deepEqual([unreadable.code, unreadable.retry], ["failed", "never"])
    may = false
    const ownDenied = yield* Effect.flip(ownRead)
    assert.ok(ownDenied._tag === "InvalidValue")
    assert.deepEqual(ownDenied.problems, ["no right"])
    const denied = yield* Effect.flip(read)
    assert.deepEqual([denied.code, denied.retry], ["denied", "never"], "current rights take priority over corruption")
    for (const transition of ["revoke", "replace"]) {
      may = true
      const entered = Promise.withResolvers<void>()
      const resume = Promise.withResolvers<void>()
      yield* Effect.addFinalizer(() => Effect.sync(() => { resume.resolve() }))
      let readers = 0
      beforeStateRead = async () => {
        readers += 1
        if (readers === 2) { entered.resolve() }
        await resume.promise
      }
      const ownPending = yield* Effect.forkChild(Effect.flip(ownRead))
      const pending = yield* Effect.forkChild(Effect.flip(read))
      yield* Effect.promise(() => entered.promise)
      if (transition === "revoke") {
        may = false
      } else {
        yield* installations.remove(created.key, created.revision)
        const replacement = yield* installations.create(installation("acme/notes"), manifest)
        assert.notEqual(replacement.installationId, created.installationId)
      }
      resume.resolve()
      const ownRefused = yield* Fiber.join(ownPending)
      assert.ok(ownRefused._tag === "InvalidValue", "own corruption must yield to current rights or binding refusal")
      if (transition === "revoke") { assert.deepEqual(ownRefused.problems, ["no right"]) }
      const refused = yield* Fiber.join(pending)
      assert.deepEqual([refused.code, refused.retry], transition === "revoke" ? ["denied", "never"] : ["unavailable", "later"],
        "a corrupt old read cannot classify a revoked or replaced target")
    }
  })
  await Effect.runPromise(Effect.scoped(program).pipe(Effect.provide(prepared.prepared.layer(Roots))))
  assert.deepEqual(asked.at(-1)?.object, { type: "acme/thing", id: ["p1"] })
})
