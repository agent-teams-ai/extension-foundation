import assert from "node:assert/strict"
import test from "node:test"
import { inspect } from "node:util"
import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { PluginStorage, RecordKind } from "../../../src/features/installations/contracts/storage.ts"
import type { PluginSettings } from "../../../src/features/settings/index.ts"
import { ann, bob, createMemoryStorage, key, run, secretSetting, value, world } from "./support.ts"

const agent = { kind: "agent" as const, id: "bot", for: "ann" }
const service = { kind: "service" as const, id: "cron" }
const api = ["https://api.example.com"]
const shown = { token: api, team: api }
const problemsOf = <A>(effect: Effect.Effect<A, unknown>) =>
  Effect.map(Effect.flip(effect), (failure) =>
    typeof failure === "object" && failure !== null && "problems" in failure ? failure.problems : failure)

test("1: own values for each person, one shared value; an agent for a person reads as that person", async () => {
  const given = world([value("mine", { default: "none" }), value("shared", { for: "everyone" })])
  const seen = await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { mine: "a" })
    yield* settings.save(key, ann, { shared: "s" })
    yield* settings.save(key, bob, { mine: "b" })
    return yield* Effect.all([ann, bob, agent, service, { kind: "agent" as const, id: "alone" }]
      .map((subject) => settings.read(key, subject)))
  }))
  assert.deepEqual(seen, [
    { mine: "a", shared: "s" }, { mine: "b", shared: "s" }, { mine: "a", shared: "s" },
    { mine: "none", shared: "s" }, { mine: "none", shared: "s" },
  ])
  assert.ok(Object.isFrozen(seen[0]))
})

test("2: a stored value that no longer matches the schema gives the default; a dropped name is left out", async () => {
  const given = world([value("count", { schema: { type: "string" }, default: "d" }), value("gone")])
  await run(given, (settings) => settings.save(key, ann, { count: "old", gone: "x" }))
  given.settings = [value("count", { schema: { type: "integer" }, default: 7 })]
  assert.deepEqual(await run(given, (settings) => settings.read(key, ann)), { count: 7 })
})

test("3: a secret answers only while the addresses are those it was entered for", async () => {
  const given = world([value("server"), secretSetting("token", [{ setting: "server" }])])
  const seen = await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { server: "https://one.example.com", token: "token-123" }, { token: ["https://one.example.com"] })
    const first = yield* settings.secret(key, ann, "token")
    yield* settings.save(key, ann, { server: "https://two.example.com" })
    const changed = yield* settings.secret(key, ann, "token")
    yield* settings.save(key, ann, { server: "https://one.example.com" })
    return { first, changed, back: yield* settings.secret(key, ann, "token"), read: yield* settings.read(key, ann) }
  }))
  const answer = { value: "token-123", sendTo: ["https://one.example.com"] }
  assert.deepEqual(seen.first, answer)
  assert.equal(seen.changed, undefined)
  assert.deepEqual(seen.back, answer)
  assert.deepEqual(seen.read.token, { secret: true, name: "token" })
})

const failingSaves = (inner: PluginStorage, state: { fail: boolean }): PluginStorage => ({
  ...inner,
  save: async (record) => {
    if (state.fail) throw new Error("storage down")
    return await inner.save(record)
  },
})

test("4: a failure at any step of save leaves the old or the new secret, never none, and no orphan", async () => {
  const state = { fail: false }
  const given = world([secretSetting("token")], failingSaves(createMemoryStorage(), state))
  const current = (settings: PluginSettings) =>
    Effect.map(settings.secret(key, ann, "token"), (found) => found?.value)
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old" }, shown)
    given.secrets.failing.add("put")
    yield* Effect.flip(settings.save(key, ann, { token: "new" }, shown))
    given.secrets.failing.clear()
    assert.equal(yield* current(settings), "old")
    assert.equal(given.secrets.refs.size, 1)
    state.fail = true
    yield* Effect.flip(settings.save(key, ann, { token: "new" }, shown))
    state.fail = false
    assert.equal(yield* current(settings), "old")
    assert.equal(given.secrets.refs.size, 1)
    given.secrets.failing.add("remove")
    yield* settings.save(key, ann, { token: "new" }, shown)
    given.secrets.failing.clear()
    assert.equal(yield* current(settings), "new")
  }))
})

test("5: the text of a secret is in no record, error or answer of read", async () => {
  const state = { fail: false }
  const inner = createMemoryStorage()
  const given = world([value("server", { default: "https://a.example.com" }), secretSetting("token")], failingSaves(inner, state))
  const seen: unknown[] = []
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "token-123" }, shown)
    seen.push(yield* settings.read(key, ann))
    given.secrets.failing.add("put")
    seen.push(yield* Effect.flip(settings.save(key, ann, { token: "token-123" }, shown)))
    given.secrets.failing.clear()
    state.fail = true
    seen.push(yield* Effect.flip(settings.save(key, ann, { token: "token-123" }, shown)))
    seen.push(yield* Effect.flip(settings.save(key, ann, { token: "token-123".repeat(2000) }, shown)))
  }))
  for (const kind of ["installation", "state", "choices", "settings"] satisfies RecordKind[]) {
    seen.push(await inner.list(kind, { from: "", to: "~" }))
  }
  assert.doesNotMatch(inspect(seen, { depth: 20 }), /token-123/)
})

test("an unknown name or a wrong value changes nothing; only a person saves", async () => {
  const given = world([value("mine"), secretSetting("token")])
  await run(given, (settings) => Effect.gen(function* () {
    assert.deepEqual(yield* problemsOf(settings.save(key, ann, { mine: "a", other: 1 })), ["other"])
    assert.deepEqual(yield* problemsOf(settings.save(key, ann, { mine: 2, token: "" }, shown)), ["mine", "token"])
    assert.deepEqual(yield* problemsOf(settings.save(key, ann, { token: "x".repeat(10_001) }, shown)), ["token"])
    assert.deepEqual(yield* problemsOf(settings.save(key, agent, { mine: "a" })), ["not a person"])
    assert.deepEqual(yield* settings.read(key, ann), { mine: "", token: { secret: true, name: "token" } })
    assert.equal(given.secrets.refs.size, 0)
    yield* settings.save(key, ann, { mine: "a", token: "t" }, shown)
    yield* settings.save(key, ann, { mine: null, token: null })
    assert.deepEqual(yield* settings.read(key, ann), { mine: "", token: { secret: true, name: "token" } })
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
    assert.equal(given.secrets.refs.size, 0)
  }))
})

test("8: an origin has no path, user name or wildcard and is written in its normal form", async () => {
  const given = world([value("server"), secretSetting("token", [{ setting: "server" }])])
  await run(given, (settings) => Effect.gen(function* () {
    for (const server of ["https://a.example.com/api", "https://*.example.com", "https://u@example.com", "https://%2A.example.com", "https://\uFF0A.example.com"]) {
      assert.deepEqual(yield* problemsOf(settings.save(key, ann, { server, token: "t" }, shown)), ["server"], server)
    }
    for (const [server, origin] of [["HTTPS://A.Example.com", "https://a.example.com"], ["http://a.example.com:80", "http://a.example.com"]] satisfies [string, string][]) {
      yield* settings.save(key, ann, { server, token: "t" }, { token: [server] })
      assert.deepEqual((yield* settings.secret(key, ann, "token"))?.sendTo, [origin])
    }
  }))
})

test("removeAll forgets the secrets first and then, for all, the records", async () => {
  const given = world([value("mine"), secretSetting("token"), secretSetting("team", undefined, "everyone")])
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { mine: "a", token: "t" }, shown)
    yield* settings.save(key, ann, { team: "u" }, shown)
    yield* settings.save(key, bob, { token: "v" }, shown)
    given.secrets.failing.add("remove")
    yield* Effect.flip(settings.removeAll(key, "secrets"))
    given.secrets.failing.clear()
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
    yield* settings.removeAll(key, "secrets")
    assert.equal(given.secrets.refs.size, 0)
    assert.deepEqual((yield* settings.read(key, ann)).mine, "a" satisfies Json)
    yield* settings.removeAll(key, "all")
    assert.deepEqual((yield* settings.read(key, ann)).mine, "" satisfies Json)
  }))
  const tombstones = await given.storage.list("settings", { from: "", to: "~" })
  assert.equal(tombstones.length, 3)
  assert.ok(tombstones.every(({ value }) => typeof value === "object" && value !== null && "closed" in value && value.closed === true))
})

test("a secret is refused unless the person was shown exactly where it goes", async () => {
  const given = world([value("server", { default: "https://one.example.com" }), secretSetting("token", [{ setting: "server" }])])
  await run(given, (settings) => Effect.gen(function* () {
    // Somebody changed the address after the form was drawn.
    yield* settings.save(key, ann, { server: "https://two.example.com" })
    for (const seen of [undefined, {}, { token: ["https://one.example.com"] }, { token: [] }]) {
      assert.deepEqual(yield* problemsOf(settings.save(key, ann, { token: "t" }, seen)), ["token"])
    }
    assert.equal(given.secrets.refs.size, 0)
    yield* settings.save(key, ann, { token: "t" }, { token: ["HTTPS://two.example.com"] })
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "t")
  }))
})

test("a secret never becomes an address, even when `sendTo` names it", async () => {
  const given = world([secretSetting("key"), secretSetting("token", [{ setting: "key" }])])
  await run(given, (settings) => Effect.gen(function* () {
    const entered = { key: "https://secret.example.com", token: "t" }
    const seen = { key: ["https://api.example.com"], token: ["https://secret.example.com"] }
    assert.deepEqual(yield* problemsOf(settings.save(key, ann, entered, seen)), ["token"])
    assert.equal(given.secrets.refs.size, 0)
  }))
})

test("a save that failed after it was stored keeps the new secret", async () => {
  const state = { fail: false }
  const inner = createMemoryStorage()
  const storage: PluginStorage = {
    ...inner,
    save: async (record) => {
      const saved = await inner.save(record)
      if (state.fail && typeof record.value === "object" && record.value !== null && !("pending" in record.value)) {
        state.fail = false
        throw new Error("the answer was lost")
      }
      return saved
    },
  }
  const given = world([secretSetting("token")], storage)
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { token: "old" }, shown)
    state.fail = true
    yield* Effect.flip(settings.save(key, ann, { token: "new" }, shown))
    state.fail = false
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "new")
  }))
})
