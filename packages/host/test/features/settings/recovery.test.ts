import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { ann, createMemoryStorage, key, run, secretSetting, value, world } from "./support.ts"

const api = ["https://api.example.com"]
const shown = { token: api, other: api }
const gate = () => ({
  entered: Effect.runSync(Deferred.make<void>()),
  release: Effect.runSync(Deferred.make<void>()),
})
const waiting = async (held: ReturnType<typeof gate>): Promise<void> => {
  await Effect.runPromise(Deferred.succeed(held.entered, undefined))
  await Effect.runPromise(Deferred.await(held.release))
}

test("mixed owners are refused before the first record write or vault put", async () => {
  const inner = createMemoryStorage()
  let writes = 0
  const given = world([value("server", { for: "everyone" }), secretSetting("token")], {
    ...inner,
    save: async (record) => { writes += 1; return inner.save(record) },
  })
  const failure = await run(given, (settings) => Effect.flip(
    settings.save(key, ann, { server: "https://api.example.com", token: "private" }, shown),
  ))
  assert.equal(failure._tag, "InvalidValue")
  if (failure._tag === "InvalidValue") assert.deepEqual(failure.problems, ["mixed owners"])
  assert.equal(writes, 0)
  assert.equal(given.secrets.refs.size, 0)
})

test("two secrets of one owner publish together, even when the second put fails", async () => {
  const base = world([secretSetting("token"), secretSetting("other")])
  let fail = false
  const given = { ...base, secrets: { ...base.secrets, store: {
    ...base.secrets.store,
    put: async (ref: string, text: string) => {
      if (fail && text === "new-other") throw new Error("put failed")
      await base.secrets.store.put(ref, text)
    },
  } } }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old-token", other: "old-other" }, shown)
    fail = true
    const refused = yield* Effect.flip(settings.save(key, ann, { token: "new-token", other: "new-other" }, shown))
    assert.equal(refused._tag, "StorageFailed")
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "old-token")
    assert.equal((yield* settings.secret(key, ann, "other"))?.value, "old-other")
    assert.equal(given.secrets.refs.size, 2)
  }))
})

test("a losing writer cannot publish or delete the winner after its delayed put completes", async () => {
  const held = gate()
  const base = world([secretSetting("token")])
  const given = { ...base, secrets: { ...base.secrets, store: {
    ...base.secrets.store,
    put: async (ref: string, text: string) => {
      if (text === "loser") await waiting(held)
      await base.secrets.store.put(ref, text)
    },
  } } }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old" }, shown)
    const losing = yield* Effect.forkChild(Effect.flip(settings.save(key, ann, { token: "loser" }, shown)))
    yield* Deferred.await(held.entered)
    try {
      yield* settings.save(key, ann, { token: "winner" }, shown)
    } finally {
      yield* Deferred.succeed(held.release, undefined)
    }
    const refused = yield* Fiber.join(losing)
    assert.equal(refused._tag, "InvalidValue")
    if (refused._tag === "InvalidValue") assert.deepEqual(refused.problems, ["settings changed"])
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "winner")
    assert.equal(given.secrets.refs.size, 1)
  }))
})

test("keep-data removal fences a delayed put, and reopening cannot expose its secret", async () => {
  const held = gate()
  const base = world([value("mine"), secretSetting("token")])
  const given = { ...base, secrets: { ...base.secrets, store: {
    ...base.secrets.store,
    put: async (ref: string, text: string) => {
      if (text === "late") await waiting(held)
      await base.secrets.store.put(ref, text)
    },
  } } }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { mine: "retained", token: "old" }, shown)
    const saving = yield* Effect.forkChild(Effect.flip(settings.save(key, ann, { token: "late" }, shown)))
    yield* Deferred.await(held.entered)
    try {
      yield* settings.removeAll(key, "secrets")
    } finally {
      yield* Deferred.succeed(held.release, undefined)
    }
    assert.equal((yield* Fiber.join(saving))._tag, "InvalidValue")
  }))
  await run(given, (settings) => Effect.gen(function* () {
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
    assert.equal((yield* settings.read(key, ann)).mine, "retained")
    yield* settings.removeAll(key, "secrets")
  }))
  assert.equal(given.secrets.refs.size, 0)
})

test("a failed old deletion stays durable and is resumed by a read after reopening", async () => {
  const given = world([secretSetting("token")])
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old" }, shown)
    given.secrets.failing.add("remove")
    yield* settings.save(key, ann, { token: "new" }, shown)
    assert.equal(given.secrets.refs.size, 2)
  }))
  given.secrets.failing.clear()
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.read(key, ann)
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "new")
  }))
  assert.equal(given.secrets.refs.size, 1)
})

test("an origin changed while the vault was reading cannot release a token to that destination", async () => {
  const held = gate()
  const base = world([value("server", { for: "everyone", default: "https://api.example.com" }),
    secretSetting("token", [{ setting: "server" }])])
  let pause = false
  const given = { ...base, secrets: { ...base.secrets, store: {
    ...base.secrets.store,
    get: async (ref: string) => {
      const text = await base.secrets.store.get(ref)
      if (pause) await waiting(held)
      return text
    },
  } } }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "private" }, shown)
    pause = true
    const reading = yield* Effect.forkChild(settings.secret(key, ann, "token"))
    yield* Deferred.await(held.entered)
    try {
      yield* settings.save(key, ann, { server: "https://other.example.com" })
    } finally {
      yield* Deferred.succeed(held.release, undefined)
    }
    assert.equal(yield* Fiber.join(reading), undefined)
    assert.equal((yield* settings.read(key, ann)).server, "https://other.example.com")
  }))
})

test("a healthy secret save resumes a full retirement backlog before reserving another reference", async () => {
  const given = world([secretSetting("token")])
  await run(given, (settings) => settings.save(key, ann, { token: "old" }, shown))
  const [current] = await given.storage.list("settings", { from: "", to: "~" })
  assert.ok(current !== undefined)
  const record = current.value
  assert.ok(record !== null && typeof record === "object" && !Array.isArray(record))
  const retired = Array.from({ length: 127 }, (_, index) => ({ ref: `orphan-${index}`, settled: true }))
  for (const { ref } of retired) await given.secrets.store.put(ref, "abandoned")
  assert.equal((await given.storage.save({ kind: "settings", key: current.key, expected: current.revision,
    value: { ...record, retired } })).saved, true)
  given.secrets.failing.add("remove")
  await run(given, (settings) => Effect.gen(function* () {
    assert.equal((yield* Effect.flip(settings.save(key, ann, { token: "new" }, shown)))._tag, "StorageFailed")
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "old")
  }))
  assert.equal(given.secrets.refs.size, 128)
  given.secrets.failing.clear()
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "new" }, shown)
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "new")
  }))
  assert.equal(given.secrets.refs.size, 1)
})

test("a reviewed save reclaims an interrupted put at capacity before reserving its own reference", async () => {
  const declarations = [secretSetting("token"), ...Array.from({ length: 126 }, (_, index) => secretSetting(`other-${index}`))]
  const given = world(declarations)
  await run(given, (settings) => settings.save(key, ann, { token: "old" }, shown))
  const [current] = await given.storage.list("settings", { from: "", to: "~" })
  assert.ok(current !== undefined)
  const record = current.value
  assert.ok(record !== null && typeof record === "object" && !Array.isArray(record))
  const extras = Object.fromEntries(Array.from({ length: 126 }, (_, index) =>
    [`other-${index}`, { ref: `active-${index}`, sendTo: api }]))
  for (const { ref } of Object.values(extras)) await given.secrets.store.put(ref, "active")
  await given.secrets.store.put("interrupted", "uncertain")
  assert.ok("secrets" in record)
  const existing = record.secrets
  assert.ok(existing !== null && typeof existing === "object" && !Array.isArray(existing))
  assert.equal((await given.storage.save({ kind: "settings", key: current.key, expected: current.revision,
    value: { ...record, secrets: { ...existing, ...extras }, pending: { id: "dead-writer", refs: ["interrupted"] } } })).saved, true)
  assert.equal(given.secrets.refs.size, 128)
  await run(given, (settings) => Effect.gen(function* () {
    const form = yield* settings.review(key, ann, "person")
    yield* settings.saveReviewed(key, ann, { expected: form.expected, values: { token: "new" }, shown })
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "new")
  }))
  assert.equal(given.secrets.refs.size, 127)
})


test("an expired settings admission never dispatches publication and still reconciles its fresh put", async () => {
  const held = gate()
  const base = world([secretSetting("token")])
  const given = { ...base, secrets: { ...base.secrets, store: {
    ...base.secrets.store,
    put: async (ref: string, text: string) => {
      if (text === "late") await waiting(held)
      await base.secrets.store.put(ref, text)
    },
  } } }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old" }, shown)
    const saving = yield* Effect.forkChild(Effect.flip(settings.save(key, ann, { token: "late" }, shown)))
    yield* Deferred.await(held.entered)
    yield* TestClock.adjust(10_000)
    yield* Deferred.succeed(held.release, undefined)
    assert.equal((yield* Fiber.join(saving))._tag, "StorageFailed")
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "old")
    assert.equal(given.secrets.refs.size, 1)
  }).pipe(Effect.provide(TestClock.layer())))
})
