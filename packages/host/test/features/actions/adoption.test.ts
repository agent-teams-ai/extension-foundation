import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { contribution, manifest, operation } from "./manifests.ts"
import { app, none, op, plugin, request, setup } from "./scene.ts"
import { active, withActions } from "./support.ts"

const independent = manifest("x/independent", {
  operations: [operation("x/independent/read")],
  contributes: [contribution("x/independent/h", "handle", "x/independent/read")],
})

test("failed access publication closes changed admissions and preserves an unrelated operation", async () => {
  const state = setup()
  state.handlers.set("x/independent/h", () => Effect.succeed({ title: "independent" }))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(app(), independent), none, new Set())
    state.refreshAccess = () => Effect.die("access publication failed")
    const changed = { ...app(), version: "2.0.0" }
    const exit = yield* Effect.exit(actions.refresh("team", active(changed, independent), none, new Set()))
    assert.equal(exit._tag, "Failure")
    assert.equal((yield* Effect.flip(actions.run(request()))).code, "unavailable")
    assert.deepEqual(yield* actions.run(request({ target: "x/independent/read" })), { title: "independent" })
    assert.equal(state.journal.some((line) => line.startsWith("acme/app/h ")), false)
    state.refreshAccess = () => Effect.void
    yield* actions.refresh("team", active(changed, independent), none, new Set())
    assert.deepEqual(yield* actions.run(request()), { title: "saved:a" })
  }))
})

test("an operation waiting in its predecessor cannot enter replacement code with the predecessor's policy", async () => {
  const state = setup()
  let replacementEffects = 0
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    state.handlers.set("x/check/p", () => Effect.andThen(Deferred.succeed(entered, undefined),
      Effect.as(Deferred.await(release), true)))
    state.handlers.set("x/independent/h", () => Effect.succeed({ title: "independent" }))
    yield* actions.refresh("team", active(app(), plugin("check", "check"), independent), none, new Set())
    const old = yield* Effect.forkChild(Effect.flip(actions.run(request())))
    yield* Deferred.await(entered)
    state.handlers.set("acme/app/h", () => Effect.sync(() => {
      replacementEffects += 1
      return { title: "replacement" }
    }))
    yield* actions.refresh("team", active({ ...app(), version: "2.0.0" }, independent), none, new Set())
    assert.deepEqual(yield* actions.run(request({ target: "x/independent/read" })), { title: "independent" })
    yield* Deferred.succeed(release, undefined)
    assert.equal((yield* Fiber.join(old)).code, "denied")
    assert.equal(replacementEffects, 0)
    assert.deepEqual(yield* actions.run(request()), { title: "replacement" })
    assert.equal(replacementEffects, 1)
  }))
})

test("revocation while a check waits is rechecked on the effective input before the handler", async () => {
  const state = setup()
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    state.handlers.set("x/check/p", () => Effect.andThen(Deferred.succeed(entered, undefined),
      Effect.as(Deferred.await(release), true)))
    yield* actions.refresh("team", active(app(), plugin("check", "check")), none, new Set())
    const old = yield* Effect.forkChild(Effect.flip(actions.run(request())))
    yield* Deferred.await(entered)
    state.decide = (asked) => asked.caller?.contribution === "acme/app/h" && asked.target === op ? "denied" : "allowed"
    yield* Deferred.succeed(release, undefined)
    assert.equal((yield* Fiber.join(old)).code, "denied")
    assert.equal(state.journal.some((line) => line.startsWith("acme/app/h ")), false)
  }))
})

test("a superseded or already published preparation cannot overwrite a successor", async () => {
  const state = setup()
  await withActions(state, (actions) => Effect.gen(function* () {
    const old = actions.prepare("team", active(app()), none, new Set())
    const next = actions.prepare("team", active({ ...app(), version: "2.0.0" }), none, new Set())
    yield* next.publish
    assert.equal((yield* Effect.exit(old.publish))._tag, "Failure")
    assert.equal((yield* Effect.exit(next.publish))._tag, "Failure")
    assert.equal(state.refreshed.length, 1)
    assert.equal(state.refreshed.at(0)?.facts.contributions.at(0)?.caller.version, "2.0.0")
    assert.deepEqual(yield* actions.run(request()), { title: "saved:a" })
  }))
})

test("a delayed publication cannot expose its old plan after a new preparation", async () => {
  const state = setup()
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    state.refreshAccess = () => Effect.andThen(Deferred.succeed(entered, undefined), Deferred.await(release))
    const old = actions.prepare("team", active(app()), none, new Set())
    const publishing = yield* Effect.forkChild(Effect.exit(old.publish))
    yield* Deferred.await(entered)
    const next = actions.prepare("team", active({ ...app(), version: "2.0.0" }), none, new Set())
    state.refreshAccess = () => Effect.void
    const successor = yield* Effect.forkChild(next.publish)
    yield* Deferred.succeed(release, undefined)
    assert.equal((yield* Fiber.join(publishing))._tag, "Failure")
    yield* Fiber.join(successor)
    assert.equal(state.refreshed.at(-1)?.facts.contributions.at(0)?.caller.version, "2.0.0")
    assert.deepEqual(yield* actions.run(request()), { title: "saved:a" })
  }))
})
