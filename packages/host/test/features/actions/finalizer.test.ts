import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { contribution, manifest } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { World } from "./support.ts"

for (const explicit of [false, true]) {
  test(`native Actions finalization pins its storage until the original write settles (${explicit ? "public pending report first" : "finalizer only"})`, { timeout: 20_000 }, async () => {
    const base = world()
    const entered = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const leaving = Promise.withResolvers<void>()
    const event = "acme/app/ping"
    let writes = 0, providerClosed = false, finished = false
    const state: World = { ...base,
      storageClosed: () => { providerClosed = true },
      store: { ...base.store, save: async (record) => {
        writes += 1
        entered.resolve()
        await release.promise
        assert.equal(providerClosed, false, "the actual adapter operation still owns its provider")
        return base.store.save(record)
      } },
    }
    state.events.push({ id: event, data: { type: "object" } })
    state.stopped.add("x/a")
    const listener = manifest("x/a", { contributes: [contribution("x/a/on", "observe", event)] })
    const closing = withActions(state, actions => Effect.gen(function* () {
      yield* actions.refresh("team", active(listener), { revision: 1, picked: {}, order: {} }, new Set())
      const caller = yield* Effect.forkChild(actions.emit("team", { name: event, id: "1", data: {} }, cause()))
      yield* Effect.promise(() => entered.promise)
      if (explicit) assert.equal((yield* actions.close).settled, false)
      leaving.resolve()
      // The observer can stop; the admitted persistence owner must still finish its one original write.
      yield* Fiber.interrupt(caller)
    })).then(() => { finished = true })
    try {
      await Promise.race([leaving.promise, closing])
      await new Promise(setImmediate)
      assert.equal(finished, false)
      assert.equal(providerClosed, false)
      assert.equal(writes, 1)
    } finally {
      release.resolve()
      await closing
    }
    assert.equal(providerClosed, true)
    assert.equal(writes, 1)
    assert.equal(base.store.records("events").length, 1)
    assert.deepEqual(state.journal, [])
  })
}
