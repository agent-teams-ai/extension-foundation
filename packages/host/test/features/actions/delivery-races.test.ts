import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { contribution, manifest } from "./manifests.ts"
import { settle } from "./scene.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { World, TestActions as Actions } from "./support.ts"

const event = "acme/app/ping"
const choices = { revision: 1, picked: {}, order: {} }
const listener = (name: string) => manifest(`x/${name}`, {
  contributes: [contribution(`x/${name}/on`, "observe", event)],
})
const refresh = (actions: Actions, ...names: readonly string[]) =>
  actions.refresh("team", active(...names.map(listener)), choices, new Set())
const publish = (actions: Actions) => actions.emit("team", { name: event, id: "1", data: {} }, cause())
const setup = (): World => {
  const state = world()
  state.events.push({ id: event, data: { type: "object" } })
  return state
}

test("a revoked listener cannot enter the replacement captured before permission finishes", async () => {
  const state = setup()
  let oldEffects = 0
  let newEffects = 0
  state.handlers.set("x/a/on", () => Effect.sync(() => { oldEffects += 1 }))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a")
    const replacement = active({ ...listener("a"), version: "2.0.0" })
    const change: { prepared?: ReturnType<Actions["prepare"]> } = {}
    state.beforeCapture = () => {
      delete state.beforeCapture
      change.prepared = actions.prepare("team", replacement, choices, new Set())
      state.handlers.set("x/a/on", () => Effect.sync(() => { newEffects += 1 }))
    }
    yield* publish(actions)
    yield* settle(state)
    assert.equal(oldEffects, 0)
    assert.equal(newEffects, 0)
    assert.equal(state.journal.length, 0)
    assert.equal(state.store.records("events").length, 1)
    const prepared = change.prepared
    assert.ok(prepared)
    yield* prepared.publish
    yield* actions.resume("team")
    yield* settle(state)
  }))
  assert.equal(oldEffects, 0)
  assert.equal(newEffects, 1)
  assert.deepEqual(state.store.records("events"), [])
})

test("a duplicate joins the reservation while an authoritative read is delayed", async () => {
  const original = setup()
  original.handlers.set("x/a/on", () => Effect.never)
  await withActions(original, (actions) => Effect.andThen(refresh(actions, "a"), Effect.andThen(publish(actions), settle(original))))
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let saves = 0
  const state: World = { ...original, store: {
    ...original.store,
    list: async () => [],
    save: async (record) => { saves += 1; return original.store.save(record) },
    read: async (kind, key) => {
      const found = await original.store.read(kind, key)
      reached.resolve()
      await released.promise
      return found
    },
  } }
  state.handlers.set("x/a/on", () => Effect.void)
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a")
    const first = yield* Effect.forkChild(publish(actions))
    yield* Effect.promise(() => reached.promise)
    const duplicate = yield* Effect.forkChild(publish(actions))
    yield* settle(state)
    assert.equal(saves, 1)
    released.resolve()
    yield* Fiber.join(first)
    yield* Fiber.join(duplicate)
    yield* settle(state)
  }))
  assert.equal(state.journal.length, 2)
  assert.deepEqual(original.store.records("events"), [])
})

test("an emit cannot overtake the startup snapshot that restores its retained root", async () => {
  const original = setup()
  original.handlers.set("x/a/on", () => Effect.never)
  await withActions(original, (actions) => Effect.andThen(refresh(actions, "a"), Effect.andThen(publish(actions), settle(original))))
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  const state: World = { ...original, store: { ...original.store, list: async (kind, range) => {
    const snapshot = await original.store.list(kind, range)
    reached.resolve()
    await released.promise
    return snapshot
  } } }
  state.handlers.set("x/a/on", () => Effect.void)
  await withActions(state, (actions) => Effect.gen(function* () {
    const refreshing = yield* Effect.forkChild(refresh(actions, "a"))
    yield* Effect.promise(() => reached.promise)
    const refused = yield* Effect.flip(publish(actions))
    assert.deepEqual({ code: refused.code, retry: refused.retry, detail: refused.detail },
      { code: "failed", retry: "later", detail: { reason: "storage" } })
    assert.equal(state.journal.length, 1, "startup has not restored the original root yet")
    assert.equal(original.store.records("events").length, 1)
    released.resolve()
    yield* Fiber.join(refreshing)
    yield* settle(state)
  }).pipe(Effect.ensuring(Effect.sync(() => released.resolve()))))
  assert.equal(state.journal.length, 2)
  assert.deepEqual(original.store.records("events"), [])
})

test("restore retries share one unresolved read and close reports its owner", async () => {
  const original = setup()
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let reads = 0
  const state: World = { ...original, store: { ...original.store, list: async () => {
    reads += 1
    reached.resolve()
    await released.promise
    return []
  } } }
  await withActions(state, (actions) => Effect.gen(function* () {
    const refreshing = yield* Effect.forkChild(refresh(actions, "a"))
    yield* Effect.promise(() => reached.promise)
    yield* TestClock.adjust(1_000)
    yield* Fiber.join(refreshing)
    yield* refresh(actions, "a")
    yield* TestClock.adjust(1_000)
    assert.equal(reads, 1)
    const report = yield* actions.close
    assert.equal(report.complete, false)
    assert.deepEqual(report.debts, [{ kind: "event-load", identity: { area: "team" }, phase: "loading" }])
    released.resolve()
    yield* settle(state)
    assert.deepEqual(yield* actions.close, { complete: true, settled: true, debts: [] })
  }))
})

test("the retained initial owner recovers after a lost acknowledgement and unreadable storage", async () => {
  const original = setup()
  let readable = false
  const state: World = { ...original, store: { ...original.store, read: (kind, key) =>
    readable ? original.store.read(kind, key) : Promise.reject(new Error("read failed")),
  } }
  state.handlers.set("x/a/on", () => Effect.void)
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a")
    original.store.losesAnswer = true
    assert.equal((yield* Effect.flip(publish(actions))).retry, "later")
    assert.equal(state.journal.length, 0)
    readable = true
    yield* TestClock.adjust(1_000)
    yield* settle(state)
  }))
  assert.equal(state.journal.length, 1)
  assert.deepEqual(original.store.records("events"), [])
})

test("a conflicting identity fences persistence of an already running listener", async () => {
  const original = setup()
  const a = Deferred.makeUnsafe<void>()
  const b = Deferred.makeUnsafe<void>()
  let writes = 0
  const state: World = { ...original, store: { ...original.store, save: async (record) => {
    writes += 1
    if (record.expected === "absent") { return original.store.save(record) }
    original.store.put("events", record.key, {
      data: { superseded: true }, observed: false,
      cause: { root: "successor", depth: 0, subject: { kind: "person", id: "alice" } },
      outer: "successor", at: 0, chain: 1, waiting: { "x/b/on": { tries: 0, next: 0 } },
    })
    return { saved: false }
  }, remove: async (kind, key, expected) => {
    writes += 1
    return original.store.remove(kind, key, expected)
  } } }
  state.handlers.set("x/a/on", () => Deferred.await(a))
  state.handlers.set("x/b/on", () => Deferred.await(b))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a", "b")
    yield* publish(actions)
    yield* settle(state)
    assert.equal(state.journal.length, 2)
    yield* Deferred.succeed(a, undefined)
    yield* settle(state)
    const successor = JSON.stringify(original.store.records("events"))
    const before = writes
    yield* Deferred.succeed(b, undefined)
    yield* settle(state)
    assert.equal(writes, before)
    assert.equal(JSON.stringify(original.store.records("events")), successor)
    yield* TestClock.adjust(1_000)
    yield* settle(state)
    assert.equal(writes, before)
    assert.equal(JSON.stringify(original.store.records("events")), successor)
    const report = yield* actions.close
    assert.equal(report.complete, false)
    assert.ok(JSON.stringify(report.debts).includes('"phase":"conflict"'))
  }))
  assert.equal(original.store.records("events").length, 1)
})

test("a newer completion stays dirty behind the one unresolved acknowledgement", async () => {
  const original = setup()
  const a = Deferred.makeUnsafe<void>()
  const b = Deferred.makeUnsafe<void>()
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let writes = 0
  let unresolved = 0
  let maximum = 0
  const state: World = { ...original, store: { ...original.store, save: async (record) => {
    writes += 1
    unresolved += 1
    maximum = Math.max(maximum, unresolved)
    if (writes === 2) { reached.resolve(); await released.promise }
    try { return await original.store.save(record) } finally { unresolved -= 1 }
  } } }
  state.handlers.set("x/a/on", () => Deferred.await(a))
  state.handlers.set("x/b/on", () => Deferred.await(b))
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a", "b")
    yield* publish(actions)
    yield* settle(state)
    yield* Deferred.succeed(a, undefined)
    yield* Effect.promise(() => reached.promise)
    yield* Deferred.succeed(b, undefined)
    yield* settle(state)
    assert.equal(writes, 2)
    released.resolve()
    yield* settle(state)
  }))
  assert.equal(maximum, 1)
  assert.equal(state.journal.length, 2)
  assert.deepEqual(original.store.records("events"), [])
})

test("closing reports a retained write and a late completion cannot invoke the listener again", async () => {
  const original = setup()
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  const state: World = { ...original, store: { ...original.store, remove: async (kind, key, expected) => {
    reached.resolve()
    await released.promise
    return original.store.remove(kind, key, expected)
  } } }
  state.handlers.set("x/a/on", () => Effect.void)
  await withActions(state, (actions) => Effect.gen(function* () {
    yield* refresh(actions, "a")
    yield* publish(actions)
    yield* Effect.promise(() => reached.promise)
    const report = yield* actions.close
    assert.equal(report.complete, false)
    assert.equal(report.settled, false)
    assert.deepEqual(report.debts, [{ kind: "event-delivery", identity: { area: "team", event, eventId: "1", root: "root-1" },
      revision: 1, phase: "writing" }])
    assert.equal((yield* Effect.flip(publish(actions))).retry, "later")
    released.resolve()
    yield* settle(state)
    assert.deepEqual(yield* actions.close, { complete: true, settled: true, debts: [] })
  }))
  assert.equal(state.journal.length, 1)
  assert.deepEqual(original.store.records("events"), [])
})
