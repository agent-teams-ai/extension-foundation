import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
const ref = { key, state: "acme/notes/count", subject: { kind: "person" as const, id: "alice" } }

test("invalidation fences a watch whose initial state read has not settled", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let delay = true
  const storage = { ...inner, read: async (kind: Parameters<typeof inner.read>[0], key: string) => {
    if (kind === "state" && delay) { delay = false; entered.resolve(); await release.promise }
    return inner.read(kind, key)
  } }
  await withFeature(storage, ({ installations, states }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    let callbacks = 0
    const watching = yield* Effect.forkChild(Effect.flip(Effect.scoped(states.watch(ref, () => { callbacks += 1 }))))
    yield* Effect.promise(() => entered.promise)
    yield* states.invalidate({ key, installationId: first.installationId, generationId: first.generationId, data: first.data })
    release.resolve()
    const refusal = yield* Fiber.join(watching)
    assert.equal(refusal._tag, "InvalidValue")
    assert.deepEqual(refusal._tag === "InvalidValue" && refusal.problems, ["watch invalidated"])
    yield* states.write(ref, { value: 8, activity: "fresh" })
    assert.equal(callbacks, 0)
  }))
})
