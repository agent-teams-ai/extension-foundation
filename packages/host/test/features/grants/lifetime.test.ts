import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { grant, key, memoryStorage, withGrants } from "./support.ts"

test("unrelated roots and additions retain a delayed root's once grant, including after restart", async () => {
  const storage = memoryStorage()
  await withGrants(storage, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [grant("x", { lasts: "once", input: "input-x" }), grant("y", { lasts: "once", input: "input-y" })], "claim")
    const admitted = yield* Deferred.make<void>()
    const delivery = yield* Deferred.make<void>()
    const a = yield* Effect.forkChild(Effect.gen(function* () {
      assert.equal(yield* grants.use(key, "x", "a"), true)
      yield* Deferred.succeed(admitted, undefined)
      yield* Deferred.await(delivery)
      // A nested operation or delayed delivery keeps the same Host root.
      assert.equal(yield* grants.use(key, "x", "a"), true)
    }))
    yield* Deferred.await(admitted)
    assert.equal(yield* grants.use(key, "y", "b"), true)
    assert.equal(yield* grants.use(key, "x", "b"), false)
    yield* grants.add(key, [grant("other")], "claim")
    yield* Deferred.succeed(delivery, undefined)
    yield* Fiber.join(a)
  }))
  await withGrants(storage, (grants) => Effect.gen(function* () {
    assert.equal(yield* grants.use(key, "y", "b"), true)
    assert.equal(yield* grants.use(key, "x", "a"), true)
    yield* grants.revoke(key, ["x"])
    assert.equal(yield* grants.use(key, "x", "a"), false)
  }))
})

test("capacity never evicts spent or revoked claim identities or restores a previous session", async () => {
  const storage = memoryStorage()
  const once = grant("once", { lasts: "once", input: "input" })
  const session = grant("session", { lasts: "session" })
  await withGrants(storage, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [once, session], "claim")
    assert.equal(yield* grants.use(key, "once", "a"), true)
    yield* grants.revoke(key, ["session"])
    yield* grants.add(key, Array.from({ length: 1998 }, (_, index) => grant(`answer-${index}`)), "claim")
    const failed = yield* Effect.flip(grants.add(key, [grant("pressure")], "claim"))
    assert.equal(failed._tag, "InvalidValue")
    assert.equal(yield* grants.use(key, "once", "a"), true)
    yield* grants.revoke(key, ["once"])
  }))
  await withGrants(storage, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [once, session], "claim")
    assert.equal(yield* grants.use(key, "once", "a"), false)
    assert.equal((yield* grants.of(key)).grants.some(({ id }) => id === "session"), false)
    assert.equal((yield* Effect.flip(grants.add(key, [grant("pressure")], "claim")))._tag, "InvalidValue")
  }))
})

test("independent grant modules conditionally claim one once grant", async () => {
  const storage = memoryStorage()
  await withGrants(storage, (grants) => grants.add(key, [grant("x", { lasts: "once", input: "input" })], "claim"))
  const answers = await Promise.all([
    withGrants(storage, (grants) => grants.use(key, "x", "a")),
    withGrants(storage, (grants) => grants.use(key, "x", "b")),
  ])
  assert.deepEqual(answers.toSorted(), [false, true])
})

test("a stale same-root read cannot bypass an acknowledged revocation", async () => {
  const storage = memoryStorage()
  await withGrants(storage, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [grant("x", { lasts: "once", input: "input" })], "claim")
    assert.equal(yield* grants.use(key, "x", "a"), true)
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    let delayed = true
    const stale = {
      ...storage,
      read: async (...args: Parameters<typeof storage.read>) => {
        const record = await storage.read(...args)
        if (delayed) {
          delayed = false
          await Effect.runPromise(Deferred.succeed(entered, undefined))
          await Effect.runPromise(Deferred.await(release))
        }
        return record
      },
    }
    const claimant = yield* Effect.forkChild(Effect.promise(() =>
      withGrants(stale, (other) => other.use(key, "x", "a"))))
    yield* Deferred.await(entered)
    yield* grants.revoke(key, ["x"])
    yield* Deferred.succeed(release, undefined)
    assert.equal(yield* Fiber.join(claimant), false)
  }))
})

test("finished claims and ordinary fresh decisions do not exhaust the replay ledger", async () => {
  await withGrants(memoryStorage(), (grants) => Effect.gen(function* () {
    for (let index = 0; index < 2001; index += 1) {
      const id = `closed-${index}`
      yield* grants.add(key, [grant(id, { lasts: "once", input: "input" })], "claim")
      assert.equal(yield* grants.use(key, id, `root-${index}`), true)
      yield* grants.retireRoot(key.area, `root-${index}`)
      yield* grants.retireClaim(key, [id])
      yield* grants.add(key, [grant(`direct-${index}`)], "direct")
    }
    assert.equal((yield* grants.of(key)).grants.length, 1)
  }))
})

test("exclusive recovery retains restored roots and quarantines ambiguous old claim identities", async () => {
  const storage = memoryStorage()
  await withGrants(storage, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [grant("pending", { lasts: "once", input: "a" }), grant("finished", { lasts: "once", input: "b" })], "claim")
    yield* grants.use(key, "pending", "a")
    yield* grants.use(key, "finished", "b")
    yield* grants.recoverRoots(key.area, ["a"], "exclusive")
    assert.deepEqual((yield* grants.of(key)).grants.map(({ id }) => id), ["pending"])
    yield* grants.recoverClaims(key.area, [{ plugin: key.plugin, ids: ["old-uncertain"] }], "exclusive")
    yield* grants.add(key, [grant("old-uncertain", { lasts: "session" })], "claim")
    assert.equal((yield* grants.of(key)).grants.some(({ id }) => id === "old-uncertain"), false)
    assert.equal(yield* grants.use(key, "pending", "a"), true)
  }))
})

test("root retirement awaits a canceled claimant's actual writer without blocking a sibling plugin", async () => {
  const storage = memoryStorage()
  const entered = Deferred.makeUnsafe<void>()
  const release = Deferred.makeUnsafe<void>()
  let delayed = false
  const slow = { ...storage, save: async (record: Parameters<typeof storage.save>[0]) => {
    if (delayed && record.key.includes(encodeURIComponent(key.plugin))) {
      delayed = false
      await Effect.runPromise(Deferred.succeed(entered, undefined))
      await Effect.runPromise(Deferred.await(release))
    }
    return storage.save(record)
  } }
  await withGrants(slow, (grants) => Effect.scoped(Effect.gen(function* () {
    yield* grants.add(key, [grant("x", { lasts: "once", input: "input" })], "claim")
    delayed = true
    const claimant = yield* Effect.forkChild(grants.use(key, "x", "actual-root"))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(claimant)
    let retired = false
    const cleanup = yield* Effect.forkChild(grants.retireRoot(key.area, "actual-root").pipe(Effect.tap(() => Effect.sync(() => { retired = true }))))
    yield* grants.add({ ...key, plugin: "acme/sibling" }, [grant("sibling")], "direct")
    assert.equal(retired, false)
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(cleanup)
    assert.deepEqual((yield* grants.of(key)).grants, [])
  })))
})

test("a late revoke notifies and invalidates sources even after its observer was canceled", async () => {
  const storage = memoryStorage()
  const entered = Deferred.makeUnsafe<void>()
  const release = Deferred.makeUnsafe<void>()
  let delayed = false
  const slow = { ...storage, save: async (record: Parameters<typeof storage.save>[0]) => {
    if (delayed) {
      delayed = false
      await Effect.runPromise(Deferred.succeed(entered, undefined))
      await Effect.runPromise(Deferred.await(release))
    }
    return storage.save(record)
  } }
  await withGrants(slow, (grants) => Effect.scoped(Effect.gen(function* () {
    yield* grants.add(key, [grant("x")], "claim")
    let notifications = 0
    yield* grants.changes(key.area, () => { notifications += 1 })
    yield* grants.retireClaim(key, []) // Wait for the preceding writer to settle.
    const before = grants.revocation(key)
    const authority = grants.authority(key)
    const other = grants.authority({ area: key.area, plugin: "test/other" })
    assert.ok(authority)
    assert.ok(other)
    assert.equal(authority(), true)
    delayed = true
    const revoke = yield* Effect.forkChild(grants.revoke(key, ["x"]))
    yield* Deferred.await(entered)
    assert.equal(authority(), false)
    assert.equal(other(), true)
    assert.equal(grants.authority(key), undefined)
    yield* Fiber.interrupt(revoke)
    assert.equal(grants.authority(key), undefined)
    assert.equal(notifications, 0)
    yield* Deferred.succeed(release, undefined)
    // Retirement's existing write barrier is the exact settlement observer, without a timing sleep.
    yield* grants.retireClaim(key, [])
    assert.equal(notifications, 1)
    assert.ok(grants.revocation(key) > before)
    assert.equal(authority(), false)
    assert.equal(other(), true)
    assert.ok(grants.authority(key)?.())
    assert.deepEqual((yield* grants.of(key)).grants, [])
  })))
})

test("a lost terminal writer failure remains observable before root retirement retries its fresh read", async () => {
  const storage = memoryStorage()
  const entered = Deferred.makeUnsafe<void>()
  const release = Deferred.makeUnsafe<void>()
  let lost = false
  const uncertain = { ...storage, save: async (record: Parameters<typeof storage.save>[0]) => {
    if (!lost) return storage.save(record)
    lost = false
    await Effect.runPromise(Deferred.succeed(entered, undefined))
    await Effect.runPromise(Deferred.await(release))
    await storage.save(record)
    throw new Error("durable writer reply lost")
  } }
  await withGrants(uncertain, (grants) => Effect.gen(function* () {
    yield* grants.add(key, [grant("x", { lasts: "once", input: "input" })], "claim")
    yield* grants.retireClaim(key, [])
    const authority = grants.authority(key)
    assert.ok(authority)
    lost = true
    const use = yield* Effect.forkChild(grants.use(key, "x", "root"))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(use)
    const retirement = yield* Effect.forkChild(Effect.flip(grants.retireRoot(key.area, "root")))
    yield* Deferred.succeed(release, undefined)
    assert.equal((yield* Fiber.join(retirement))._tag, "StorageFailed")
    assert.equal(authority(), false)
    assert.equal((yield* grants.of(key)).grants.length, 1)
    yield* grants.retireRoot(key.area, "root")
    assert.deepEqual((yield* grants.of(key)).grants, [])
  }))
})

test("session-only policy changes invalidate only the owning plugin's authority snapshot", async () => {
  await withGrants(memoryStorage(), (grants) => Effect.gen(function* () {
    const own = grants.authority(key)
    const sibling = grants.authority({ area: key.area, plugin: "test/other" })
    assert.ok(own)
    assert.ok(sibling)
    yield* grants.add(key, [grant("session-change", { lasts: "session", answer: "no" })], "direct")
    assert.equal(own(), false)
    assert.equal(sibling(), true)
  }))
})

test("once receipts advance only the owning root's proof and revoke still fences it", async () => {
  await withGrants(memoryStorage(), (grants) => Effect.gen(function* () {
    yield* grants.add(key, [grant("once-receipt", { lasts: "once", input: "receipt" })], "claim")
    yield* grants.retireClaim(key, [])
    const first = grants.authority(key, "root:first")
    const other = grants.authority(key, "root:other")
    assert.ok(first); assert.ok(other)
    const results = yield* Effect.all([first.use("once-receipt"), other.use("once-receipt")], { concurrency: 2 })
    assert.equal(results.filter(Boolean).length, 1)
    const winner = results[0] ? first : other
    const loser = results[0] ? other : first
    assert.equal(winner(), true)
    assert.equal(loser(), false)
    assert.equal(yield* winner.use("once-receipt"), true, "confirmation for the same root advances its exact proof")
    assert.equal(winner(), true)
    yield* grants.revoke(key, ["once-receipt"])
    yield* grants.retireClaim(key, [])
    assert.equal(winner(), false)
  }))
})
