import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Exit } from "effect"
import { TestClock } from "effect/testing"
import { contribution, manifest } from "./manifests.ts"
import { settle } from "./scene.ts"
import { active, cause, withActions, world } from "./support.ts"

const event = "acme/app/ping"
const choices = { revision: 1, picked: {}, order: {} }
const listener = manifest("x/a", { contributes: [contribution("x/a/on", "observe", event)] })

test("revocation while history.start waits prevents the captured listener from entering", async () => {
  const state = world()
  state.events.push({ id: event, data: { type: "object" } })
  const started = Deferred.makeUnsafe<void>()
  const released = Deferred.makeUnsafe<void>()
  let oldEffects = 0
  let newEffects = 0
  state.handlers.set("x/a/on", () => Effect.sync(() => { oldEffects += 1 }))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(listener), choices, new Set())
    state.afterHistoryStart = () => Effect.gen(function* () {
      delete state.afterHistoryStart
      yield* Deferred.succeed(started, undefined)
      yield* Deferred.await(released)
    })
    yield* actions.emit("team", { name: event, id: "1", data: {} }, cause())
    yield* Deferred.await(started)
    assert.equal(state.history.length, 1)
    const replacement = active({ ...listener, version: "2.0.0" })
    const candidate = actions.prepare("team", replacement, choices, new Set())
    state.refreshAccess = () => Effect.die("publication failed")
    assert.ok(Exit.isFailure(yield* Effect.exit(candidate.publish)))
    yield* Deferred.succeed(released, undefined)
    yield* settle(state)
    assert.equal(oldEffects, 0)
    assert.equal(newEffects, 0)
    assert.equal(state.journal.length, 0)
    state.refreshAccess = () => Effect.void
    state.handlers.set("x/a/on", () => Effect.sync(() => { newEffects += 1 }))
    yield* actions.prepare("team", replacement, choices, new Set()).publish
    yield* actions.resume("team")
    yield* TestClock.adjust(1_000)
    yield* settle(state)
  }).pipe(Effect.ensuring(Deferred.succeed(released, undefined))))
  assert.equal(oldEffects, 0)
  assert.equal(newEffects, 1)
  assert.deepEqual(state.store.records("events"), [])
})

test("pre-capture wait is invalidated when its original action plan is replaced", async () => {
  const target = "acme/app/save"
  const original = manifest("acme/app", {
    operations: [{ id: target, exportName: "save", input: {}, output: {}, allow: [], uses: [] }],
    contributes: [contribution("acme/app/h", "handle", target)],
  })
  const state = world()
  await withActions(state, actions => Effect.gen(function* () {
    yield* actions.refresh("team", active(original), choices, new Set())
    const waiting = actions.prepareWait({ area: "team", target, input: {}, cause: cause() })
    assert.ok(waiting)
    assert.equal(yield* waiting.wait, true)
    assert.equal(waiting.current(), true)
    const next = actions.prepare("team", active({ ...original, version: "2.0.0" }), choices, new Set())
    assert.equal(waiting.current(), false, "new plan revokes the original before publication")
    yield* next.publish
    assert.equal(waiting.current(), false)
  }))
})
