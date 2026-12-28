import assert from "node:assert/strict"
import test from "node:test"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { PlaceChoicesContract, PluginStorageContract } from "../../../src/features/place-choices/composition/place-choices.contracts.ts"
import type { PlaceChoicesPorts } from "../../../src/features/place-choices/composition/place-choices.contracts.ts"
import { placeChoicesGroup } from "../../../src/features/place-choices/composition/place-choices.group.ts"
import type { PlaceChoices } from "../../../src/features/place-choices/contracts/place-choices.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
const owner = { authority: "extension-foundation", path: ["host"] }
const storageDeclaration = declareModule({ moduleId: "extension-foundation/host/storage", implementationId: "extension-foundation/host/storage/memory", owner, provides: [PluginStorageContract.provide()], slots: [] })
const rootDeclaration = declareModule({ moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default", owner, provides: [], slots: [PlaceChoicesContract.slot("choices", required())] })
class Roots extends Context.Service<Roots, { readonly feature: { readonly choices: PlaceChoices } }>()("test/place-choices") {}
const withChoices = async <A, E>(storage: ReturnType<typeof createMemoryStorage>, work: (choices: PlaceChoices) => Effect.Effect<A, E>) => {
  const provider = implement<PlaceChoicesPorts>()(storageDeclaration, () => Effect.succeed({ instance: storage, capabilities: { "extension-foundation/host/storage": storage } }))
  const root = implement<PlaceChoicesPorts>()(rootDeclaration, (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }))
  const prepared = await effectFor<PlaceChoicesPorts>().prepare({ profileId: "extension-foundation/host/place-choices/test", modules: [provider, group("extension-foundation/host/test", [placeChoicesGroup, root])], roots: { feature: root } })
  if (prepared.status !== "prepared") throw new Error(JSON.stringify(prepared))
  return Effect.runPromise(Effect.flatMap(Roots, ({ feature }) => work(feature.choices)).pipe(Effect.provide(prepared.prepared.layer(Roots))))
}
const ann = { kind: "person" as const, id: "ann" }
const bob = { kind: "person" as const, id: "bob" }

test("unknown contribution IDs survive restart without crossing person or area", async () => {
  const storage = createMemoryStorage()
  const arrangement = { hidden: ["disabled/view"], order: ["disabled/view", "active/view"] }
  await withChoices(storage, (choices) => choices.save("team", ann, "app/tabs", arrangement))
  await withChoices(storage, (choices) => Effect.gen(function* () {
    assert.deepEqual(yield* choices.read("team", ann, "app/tabs"), arrangement)
    assert.deepEqual(yield* choices.read("team", bob, "app/tabs"), { hidden: [], order: [] })
    assert.deepEqual(yield* choices.read("other", ann, "app/tabs"), { hidden: [], order: [] })
    const failure = yield* Effect.flip(choices.save("team", { kind: "agent", id: "bot", for: "ann" }, "app/tabs", { hidden: [], order: [] }))
    assert.equal(failure._tag, "InvalidValue")
    assert.deepEqual(yield* choices.read("team", ann, "app/tabs"), arrangement)
  }))
})

test("a committed layout notifies outside its write and stops with the subscriber scope", async () => {
  await withChoices(createMemoryStorage(), (choices) => Effect.gen(function* () {
    let calls = 0
    yield* Effect.scoped(Effect.gen(function* () {
      yield* choices.changes("team", () => { calls += 1 })
      yield* choices.save("team", ann, "app/tabs", { hidden: [], order: ["one"] })
      assert.equal(calls, 1)
      const failure = yield* Effect.flip(choices.save("team", ann, "app/tabs", { hidden: [], order: Array.from({ length: 201 }, (_, i) => `${i}`) }))
      assert.equal(failure._tag, "InvalidValue")
      assert.equal(calls, 1)
    }))
    yield* choices.save("team", ann, "app/tabs", { hidden: [], order: ["two"] })
    assert.equal(calls, 1)
  }))
})
