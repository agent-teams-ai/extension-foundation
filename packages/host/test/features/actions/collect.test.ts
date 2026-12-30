import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"

const target = "test/document/title-review"
const owner = manifest("test/document", { operations: [operation(target, { allow: ["collect"], readOnly: true })] })
const plugin = (id: string) => manifest(`test/${id}`, { contributes: [contribution(`test/${id}/review`, "collect", target)] })

test("collect keeps declared order, isolates invalid and denied authors, and never invokes a denied author", async () => {
  const state = world()
  state.decide = (request) => request.caller?.plugin === "test/denied" ? "denied" : "allowed"
  const result = await withActions(state, (actions) => Effect.gen(function* () {
    const release = yield* Deferred.make<void>()
    const entered = yield* Deferred.make<void>()
    state.handlers.set("test/slow/review", () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.andThen(Deferred.await(release), Effect.succeed({ title: "first" }))))
    state.handlers.set("test/fast/review", () => Effect.succeed({ title: "second" }))
    state.handlers.set("test/bad/review", () => Effect.succeed({ title: 1 }))
    state.handlers.set("test/denied/review", () => Effect.die("must not run"))
    yield* actions.refresh("team", active(owner, plugin("slow"), plugin("fast"), plugin("bad"), plugin("denied")),
      { revision: 1, picked: {}, order: { [target]: ["test/slow/review", "test/fast/review", "test/bad/review", "test/denied/review"] } }, new Set())
    const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
    yield* Deferred.await(entered)
    yield* Deferred.succeed(release, undefined)
    return yield* Fiber.join(fiber)
  }))
  assert.deepEqual(result, [
    { source: "test/slow/review", status: "finding", value: { title: "first" } },
    { source: "test/fast/review", status: "finding", value: { title: "second" } },
    { source: "test/bad/review", status: "invalid" },
    { source: "test/denied/review", status: "denied" },
  ])
  assert.ok(!state.journal.some((entry) => entry.startsWith("test/denied/review ")))
})

test("collect returns no contributions with no plugins and isolates a timed-out author", async () => {
  const state = world()
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(owner), { revision: 1, picked: {}, order: {} }, new Set())
    assert.deepEqual(yield* actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }), [])
    const entered = yield* Deferred.make<void>()
    state.handlers.set("test/slow/review", () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.never))
    state.handlers.set("test/fast/review", () => Effect.succeed({ title: "ok" }))
    yield* actions.refresh("team", active(owner, plugin("slow"), plugin("fast")), { revision: 2, picked: {}, order: {} }, new Set())
    const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
    yield* Deferred.await(entered)
    yield* TestClock.adjust("2 seconds")
    assert.deepEqual(yield* Fiber.join(fiber), [
      { source: "test/fast/review", status: "finding", value: { title: "ok" } },
      { source: "test/slow/review", status: "timeout" },
    ])
  }))
})

test("revoking the owner cannot publish an old generation's late answer", async () => {
  const state = world()
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    state.handlers.set("test/slow/review", () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.andThen(Deferred.await(release), Effect.succeed({ title: "stale" }))))
    yield* actions.refresh("team", active(owner, plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
    const fiber = yield* Effect.forkChild(Effect.exit(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() })))
    yield* Deferred.await(entered)
    yield* actions.refresh("team", active(), { revision: 2, picked: {}, order: {} }, new Set())
    yield* Deferred.succeed(release, undefined)
    const result = yield* Fiber.join(fiber)
    assert.equal(result._tag, "Failure")
  }))
})

test("revoking a contributor's permission while its answer is pending prevents publication", async () => {
  const state = world()
  let allowed = true
  state.decide = () => allowed ? "allowed" : "denied"
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    state.handlers.set("test/slow/review", () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.andThen(Deferred.await(release), Effect.succeed({ title: "private" }))))
    yield* actions.refresh("team", active(owner, plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
    const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
    yield* Deferred.await(entered)
    allowed = false
    state.authorityRevision += 1
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual(yield* Fiber.join(fiber), [])
  }))
})

for (const removed of ["fast", "slow"] as const) {
  test(`revoking ${removed} retains the other admitted contribution`, async () => {
    const state = world()
    await withActions(state, (actions) => Effect.gen(function* () {
      const slowEntered = yield* Deferred.make<void>()
      const fastEntered = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      state.handlers.set("test/fast/review", () => Effect.andThen(Deferred.succeed(fastEntered, undefined), Effect.succeed({ title: "fast" })))
      state.handlers.set("test/slow/review", () => Effect.andThen(Deferred.succeed(slowEntered, undefined), Effect.andThen(Deferred.await(release), Effect.succeed({ title: "slow" }))))
      yield* actions.refresh("team", active(owner, plugin("fast"), plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
      const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
      yield* Deferred.await(slowEntered)
      yield* Deferred.await(fastEntered)
      for (let turn = 0; turn < 20; turn += 1) {yield* Effect.yieldNow}
      yield* actions.refresh("team", active(owner, plugin(removed === "fast" ? "slow" : "fast")), { revision: 2, picked: {}, order: {} }, new Set())
      yield* Deferred.succeed(release, undefined)
      assert.deepEqual(yield* Fiber.join(fiber), [{ source: `test/${removed === "fast" ? "slow" : "fast"}/review`, status: "finding", value: { title: removed === "fast" ? "slow" : "fast" } }])
    }))
  })
}

for (const mode of ["uncapturable", "captureThrows"] as const) {
test(`one ${mode} contributor does not prevent a ready neighbour`, async () => {
  const state = world()
  state[mode].add("test/slow")
  state.handlers.set("test/fast/review", () => Effect.succeed({ title: "ready" }))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(owner, plugin("slow"), plugin("fast")), { revision: 1, picked: {}, order: {} }, new Set())
    const request = { area: "team", target, input: { title: "draft" }, cause: cause() }
    assert.equal(actions.prepareWait(request), undefined)
    assert.deepEqual(yield* actions.run(request), [
      { source: "test/fast/review", status: "finding", value: { title: "ready" } },
      { source: "test/slow/review", status: "unavailable" },
    ])
  }))
})
}

test("more than eight held authors cannot exhaust a fast author's publication check", async () => {
  const state = world()
  const held = Array.from({ length: 16 }, (_, i) => `held${String(i).padStart(2, "0")}`)
  let fastDecisions = 0
  state.decide = (request) => { if (request.caller?.plugin === "test/fast") fastDecisions += 1; return "allowed" }
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    for (const name of held) state.handlers.set(`test/${name}/review`, () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.never))
    state.handlers.set("test/fast/review", () => Effect.succeed({ title: "fast" }))
    yield* actions.refresh("team", active(owner, ...held.map(plugin), plugin("fast")), { revision: 1, picked: {}, order: {
      [target]: [...held.map(name => `test/${name}/review`), "test/fast/review"],
    } }, new Set())
    const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
    yield* Deferred.await(entered)
    yield* TestClock.adjust("5 seconds")
    const answer = yield* Fiber.join(fiber)
    assert.ok(Array.isArray(answer))
    assert.deepEqual(answer.at(-1), { source: "test/fast/review", status: "finding", value: { title: "fast" } })
    assert.ok(fastDecisions >= 3)
  }))
})

test("a contributor needing send is denied before execution and cannot raise the owner's read effect", async () => {
  const state = world()
  state.capabilities.push({ id: "test/send", effect: "send", input: {}, output: {}, contract: "sha256:0" })
  const risky = manifest("test/risky", { contributes: [contribution("test/risky/review", "collect", target, { uses: [{ id: "test/send" }] })] })
  state.handlers.set("test/risky/review", () => Effect.die("must not run"))
  state.handlers.set("test/fast/review", () => Effect.succeed({ title: "safe" }))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(owner, risky, plugin("fast")), { revision: 1, picked: {}, order: {} }, new Set())
    assert.equal(actions.describe("team", target)?.effect, "read")
    assert.deepEqual(yield* actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }), [
      { source: "test/fast/review", status: "finding", value: { title: "safe" } },
      { source: "test/risky/review", status: "denied" },
    ])
    assert.ok(!state.journal.some((entry) => entry.startsWith("test/risky/review ")))
  }))
})

test("final publication omits an already checked fast finding revoked during a sibling's rights check", async () => {
  const state = world()
  state.handlers.set("test/fast/review", () => Effect.succeed({ title: "fast" }))
  state.handlers.set("test/slow/review", () => Effect.succeed({ title: "slow" }))
  await withActions(state, (actions) => Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const fastChecked = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const calls = new Map<string, number>()
    state.decideAsync = (request) => {
      const name = request.caller?.plugin ?? ""
      const count = (calls.get(name) ?? 0) + 1
      calls.set(name, count)
      const answer = Effect.succeed({ allowed: true as const, limits: [], objects: "every" as const })
      if (count === 3 && name === "test/fast") return Effect.andThen(Deferred.succeed(fastChecked, undefined), answer)
      if (count === 3 && name === "test/slow") return Effect.andThen(Deferred.succeed(entered, undefined), Effect.andThen(Deferred.await(release), answer))
      return answer
    }
    yield* actions.refresh("team", active(owner, plugin("fast"), plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
    const fiber = yield* Effect.forkChild(actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }))
    yield* Deferred.await(entered)
    yield* Deferred.await(fastChecked)
    state.authorityByPlugin.set("test/fast", 1)
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual(yield* Fiber.join(fiber), [{ source: "test/slow/review", status: "finding", value: { title: "slow" } }])
  }))
})

test("the post-scope sweep omits a finding revoked during capture release", async () => {
  const state = world()
  state.handlers.set("test/fast/review", () => Effect.succeed({ title: "fast" }))
  state.handlers.set("test/slow/review", () => Effect.succeed({ title: "slow" }))
  state.onRelease = (plugin) => { if (plugin === "test/fast") state.authorityByPlugin.set(plugin, 1) }
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(owner, plugin("fast"), plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
    assert.deepEqual(yield* actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }), [
      { source: "test/slow/review", status: "finding", value: { title: "slow" } },
    ])
  }))
})

test("the post-scope sweep omits a finding whose execution retires during release", async () => {
  const state = world()
  state.handlers.set("test/fast/review", () => Effect.succeed({ title: "fast" }))
  state.handlers.set("test/slow/review", () => Effect.succeed({ title: "slow" }))
  state.onRelease = (plugin) => { if (plugin === "test/fast") state.stopped.add(plugin) }
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* actions.refresh("team", active(owner, plugin("fast"), plugin("slow")), { revision: 1, picked: {}, order: {} }, new Set())
    assert.deepEqual(yield* actions.run({ area: "team", target, input: { title: "draft" }, cause: cause() }), [
      { source: "test/slow/review", status: "finding", value: { title: "slow" } },
    ])
  }))
})
