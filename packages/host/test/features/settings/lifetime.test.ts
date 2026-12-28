import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { ann, bob, key, run, secretSetting, value, world, identityCustody } from "./support.ts"

const origins = { token: ["https://api.example.com"] }

test("a fresh installation never inherits a closed namespace and old purge cannot remove its binding", async () => {
  const given = world([value("mine"), secretSetting("token")])
  const old = given.installationId
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { mine: "old", token: "old-secret" }, origins)
    yield* settings.retire(key, { installationId: old, what: "secrets" })
    given.installationId = "fresh-installation"
    assert.equal((yield* settings.read(key, ann)).mine, "")
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
    yield* settings.save(key, ann, { mine: "fresh", token: "fresh-secret" }, origins)
    yield* settings.retire(key, { installationId: old, what: "all" })
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "fresh-secret")
    assert.equal((yield* settings.read(key, ann)).mine, "fresh")
  }))
  assert.equal((await given.storage.list("settings", { from: "", to: "~" })).length, 1)
})

test("the trusted authorization callback runs after custody wait and before any intent or put", async () => {
  const entered = Effect.runSync(Deferred.make<void>())
  const release = Effect.runSync(Deferred.make<void>())
  let manager = true
  let checked = 0
  const base = world([secretSetting("token")])
  const given = { ...base, custody: { ...identityCustody,
    share: <A, E, R>(_key: typeof key, use: Effect.Effect<A, E, R>) => Effect.gen(function* () {
      yield* Deferred.succeed(entered, undefined)
      yield* Deferred.await(release)
      return yield* use
    }),
  } }
  await run(given, (settings) => Effect.gen(function* () {
    const pending = yield* Effect.forkChild(Effect.flip(settings.saveAdmitted(key, ann,
      { installationId: given.installationId, installationRevision: given.installationRevision, values: { token: "must-not-put" }, shown: origins }, async () => { checked += 1; return manager })))
    yield* Deferred.await(entered)
    assert.equal(checked, 0)
    manager = false
    yield* Deferred.succeed(release, undefined)
    const refused = yield* Fiber.join(pending)
    assert.equal(refused._tag, "InvalidValue")
    assert.equal(checked, 1)
  }))
  assert.equal(given.secrets.refs.size, 0)
  assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), [])
})

test("a legacy personal target cannot become shared while the same lifetime waits for custody", async () => {
  const entered = Effect.runSync(Deferred.make<void>())
  const release = Effect.runSync(Deferred.make<void>())
  let checked = 0
  const base = world([value("address", { for: "person" })])
  const given = { ...base, custody: { ...identityCustody,
    share: <A, E, R>(_key: typeof key, use: Effect.Effect<A, E, R>) => Effect.gen(function* () {
      yield* Deferred.succeed(entered, undefined)
      yield* Deferred.await(release)
      return yield* use
    }),
  } }
  await run(given, (settings) => Effect.gen(function* () {
    const pending = yield* Effect.forkChild(Effect.flip(settings.saveAdmitted(key, ann,
      { installationId: given.installationId, installationRevision: given.installationRevision, values: { address: "private" } },
      async () => { checked += 1; return true })))
    yield* Deferred.await(entered)
    given.settings = [value("address", { for: "everyone" })]
    given.installationRevision += 1
    yield* Deferred.succeed(release, undefined)
    const refused = yield* Fiber.join(pending)
    assert.equal(refused._tag, "InvalidValue")
    if (refused._tag === "InvalidValue") assert.deepEqual(refused.problems, ["installation changed"])
    assert.equal(checked, 0)
  }))
  assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), [])
})

test("durable pending removal excludes an absent person owner and survives module restart", async () => {
  const given = world([secretSetting("token")])
  await run(given, (settings) => settings.save(key, ann, { token: "old" }, origins))
  given.pending = {
    installationId: given.installationId, owner: "writer", basis: "basis", successorBasis: "next",
    payload: "remove-payload",
    binding: { operation: "remove", by: ann, action: "remove", choice: "keep", acceptedAt: 0, expiresAt: 10000 },
    request: { domainId: "test-domain", attemptId: "remove", basis: "basis",
      candidate: { generationId: "next-generation", closureId: "closure", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
  }
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.retire(key, { installationId: given.installationId, what: "secrets" })
    const refused = yield* Effect.flip(settings.save(key, bob, { token: "forbidden" }, origins))
    assert.equal(refused._tag, "InvalidValue")
    if (refused._tag === "InvalidValue") assert.deepEqual(refused.problems, ["installation retiring"])
    assert.equal(yield* settings.secret({ ...key, installationId: given.installationId }, bob, "token"), undefined)
  }))
  assert.equal(given.secrets.refs.size, 0)
  assert.equal((await given.storage.list("settings", { from: "", to: "~" })).length, 1)
  delete given.pending
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, bob, { token: "new-approved-save" }, origins)
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
    assert.equal((yield* settings.secret(key, bob, "token"))?.value, "new-approved-save")
  }))
})

test("a captured old lifetime cannot read the new installation's values or touch its vault", async () => {
  const base = world([secretSetting("token")])
  let gets = 0
  const given = { ...base, secrets: { ...base.secrets, store: { ...base.secrets.store,
    get: async (ref: string) => { gets += 1; return base.secrets.store.get(ref) },
  } } }
  const old = given.installationId
  await run(given, (settings) => Effect.gen(function* () {
    given.installationId = "fresh"
    yield* settings.save(key, ann, { token: "new-only" }, origins)
    assert.equal(yield* settings.secret({ ...key, installationId: old }, ann, "token"), undefined)
    assert.equal((yield* Effect.flip(settings.read({ ...key, installationId: old }, ann)))._tag, "InvalidValue")
  }))
  assert.equal(gets, 0)
})
