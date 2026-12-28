import type { Archive } from "../../../src/features/installations/contracts/archive.ts"
import { admissionFor } from "./admission-support.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { nextGenerationId } from "../../../src/features/installations/index.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { Running } from "../../../src/features/running/contracts/running.ts"
import { StartFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import { barrier, cause, installation, key, lifetime, manifest, ports, scenario, world } from "./support.ts"

const objectRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const preparedChange = (running: Running, installations: Installations, archive: Archive) => Effect.gen(function* () {
  const current = yield* installations.create(installation(), manifest())
  yield* running.start(current, manifest(), ports)
  const slot = yield* installations.observe(key())
  const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...selection } = {
    ...current, generation: current.generation + 1, generationId: nextGenerationId(slot)!, digest: "sha256:update-close",
    headRevision: "head:update-close", version: "2.0.0", basis: "proposed",
  }
  const reservation = yield* installations.reserveAdmitted(slot, { installationId: current.installationId, basis: slot.basis, selection,
    binding: { operation: "operation:update-close", by: current.runsAs, action: "update", choice: "same" },
    request: { domainId: current.domainId, attemptId: "attempt:update-close", basis: slot.basis,
      expectedHead: { generationId: current.generationId, revision: current.headRevision },
      candidate: { generationId: selection.generationId, closureId: selection.digest,
        contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
  }, admissionFor(current, "operation:update-close"))
  assert.ok(reservation.pending?.selection)
  yield* archive.saveManifest(current.key.area, selection.digest, { ...manifest(), version: "2.0.0" })
  const next = { ...reservation.pending.selection, revision: current.revision, generationSequence: reservation.generationSequence }
  return { admit: admissionFor(current, "operation:update-close"), current, next, reservation, manifest: { ...manifest(), version: "2.0.0" }, ports,
    deadline: (yield* Clock.currentTimeMillis) + 10, adopt: (selected: typeof next) => Effect.succeed(selected) }
})

test("close retains a pre-handle lookup and refuses late candidate acquisition", async () => {
  const base = createMemoryStorage()
  const blocked = barrier()
  let armed = false
  const storage = { ...base, installationSlots: { ...base.installationSlots, observe: async (...args: Parameters<typeof base.installationSlots.observe>) => {
    if (armed) await blocked.wait()
    return base.installationSlots.observe(...args)
  } } }
  const seen = world({ storage })
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    armed = true
    const updating = yield* Effect.forkChild(running.update(change))
    yield* blocked.entered
    yield* TestClock.adjust("10 millis")
    assert.equal((yield* Fiber.join(updating)).publication, "pending")
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    assert.equal((yield* Fiber.join(stopping)).settled, false)
    assert.equal(running.status(key()), "stopping")
    armed = false
    blocked.release()
    yield* Effect.promise(() => new Promise(setImmediate))
    assert.equal(seen.acquired, 1)
    assert.equal(running.status(key()), "stopped")
  }).pipe(Effect.ensuring(Effect.sync(blocked.release))))
})

test("a transient pre-handle lookup failure can reconcile the same attempt after recovery", async () => {
  const base = createMemoryStorage()
  let failOnce = false
  const storage = { ...base, installationSlots: { ...base.installationSlots, observe: async (...args: Parameters<typeof base.installationSlots.observe>) => {
    if (failOnce) { failOnce = false; throw new Error("storage-unavailable") }
    return base.installationSlots.observe(...args)
  } } }
  const seen = world({ storage })
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    failOnce = true
    assert.equal((yield* running.update(change)).publication, "pending")
    const recovered = yield* running.reconcile(key(), "operation:update-close")
    assert.equal(recovered?.publication, "committed")
    assert.equal(recovered?.adoption, "matched")
    assert.equal(seen.acquired, 2)
  }))
})

test("close retains a blocked adoption and its late acknowledgement cannot publish to the closed owner", async () => {
  const blocked = barrier()
  let writes = 0
  const seen = world()
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    const updating = yield* Effect.forkChild(running.update({ ...change, adopt: (selected, guard) => Effect.promise(async () => {
      await blocked.wait()
      if (guard.current() && !guard.signal.aborted) writes += 1
      return selected
    }) }))
    yield* blocked.entered
    yield* TestClock.adjust("10 millis")
    assert.equal((yield* Fiber.join(updating)).adoption, "pending")
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    assert.equal((yield* Fiber.join(stopping)).settled, false)
    blocked.release()
    yield* Effect.promise(() => new Promise(setImmediate))
    assert.equal(writes, 0)
    assert.equal(running.status(key()), "stopped")
  }).pipe(Effect.ensuring(Effect.sync(blocked.release))))
})

test("unknown durable rejection after preparation failure remains an authority hold until its exact fence recovers", async () => {
  const base = createMemoryStorage()
  let failBuild = false
  let rejectUnavailable = false
  const storage = { ...base, installationSlots: { ...base.installationSlots, observe: async (...args: Parameters<typeof base.installationSlots.observe>) => {
    if (rejectUnavailable) throw new Error("rejection-storage-unavailable")
    return base.installationSlots.observe(...args)
  } } }
  const seen = world({ storage, building: () => Effect.suspend(() => {
    if (!failBuild) return Effect.void
    rejectUnavailable = true
    return Effect.fail(new StartFailed({ reason: "failed" }))
  }) })
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    failBuild = true
    const failed = yield* running.update(change)
    assert.ok(failed.holds.includes("authority"))
    assert.equal(failed.publication, "pending", "an unknown owned rejection cannot report not-requested")
    assert.equal(failed.cleanup, "pending")
    rejectUnavailable = false
    // Join an original rejection already in flight before explicitly retrying the same fence.
    const joined = yield* running.reconcile(key(), "operation:update-close")
    assert.ok(joined)
    assert.ok(joined.publication === "pending" || joined.publication === "rejected")
    if (joined.publication === "pending") assert.ok(joined.holds.includes("authority"))
    const recovered = yield* running.reconcile(key(), "operation:update-close")
    assert.equal(recovered?.publication, "rejected")
    assert.equal(recovered?.holds.includes("authority"), false)
    const outcome = yield* installations.outcome(key(), "operation:update-close")
    assert.ok(outcome && "status" in outcome)
    assert.equal(outcome.status, "rejected")
    assert.equal(outcome.payload, change.reservation.pending?.payload)
    assert.equal(outcome.binding.operation, "operation:update-close")
  }))
})

test("a stale-current refusal retains its exact fence across an unknown rejection reply", async () => {
  const base = createMemoryStorage()
  let armed = false
  let unavailable = true
  let observations = 0
  const storage = { ...base, installationSlots: { ...base.installationSlots, observe: async (...args: Parameters<typeof base.installationSlots.observe>) => {
    if (armed && ++observations > 1 && unavailable) throw new Error("fence-unavailable")
    return base.installationSlots.observe(...args)
  } } }
  const seen = world({ storage })
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    armed = true
    const refused = yield* running.update({ ...change, current: { ...change.current, generationId: "stale-source" } })
    assert.equal(refused.publication, "pending")
    assert.equal(refused.reason, "stale-intent")
    assert.ok(refused.holds.includes("authority"))
    unavailable = false
    const recovered = yield* running.reconcile(key(), "operation:update-close")
    assert.equal(recovered?.publication, "rejected")
    assert.equal(recovered?.reason, "stale-intent")
    assert.equal(seen.acquired, 1)
  }))
})

for (const denial of ["not-allowed", "timeout", "arbitrary"]) {
  test(`fresh LMU publication uses the original admitted hook (${denial}) and cannot select rejected business work`, async () => {
    const seen = world()
    const entered = Promise.withResolvers<void>()
    let admissions = 0
    await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
      const change = yield* preparedChange(running, installations, archive)
      const admit: Parameters<Running["update"]>[0]["admit"] = facts => change.admit(facts).pipe(Effect.andThen(Effect.sync(() => {
        admissions += 1
        entered.resolve()
      })), Effect.andThen(denial === "timeout" ? Effect.never : Effect.fail(Object.assign(new Error("denied"), {
        code: denial === "arbitrary" ? "provider-secret-code" : "not-allowed",
      }))))
      const updating = yield* Effect.forkChild(running.update({ ...change, admit }))
      yield* Effect.promise(() => entered.promise)
      if (denial === "timeout") yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(updating)
      const result = yield* running.reconcile(key(), "operation:update-close")
      assert.equal(result?.publication, "rejected")
      assert.equal(result?.reason, denial === "timeout" ? "authorization-unavailable" : denial === "arbitrary" ? "change-refused" : "not-allowed")
      assert.equal((yield* installations.get(key()))?.generationId, change.current.generationId)
      const replay = yield* running.update({ ...change, admit: () => Effect.die(new Error("historical result reauthorized")) })
      assert.equal(replay.publication, "rejected")
      assert.equal(admissions, 1)
      assert.equal(yield* running.invoke(key(), "old", { input: "A" }, { cause, lifetime, admitted: () => true }), "A")
    }))
  })
}

test("denied admission retains the same rejection through lost storage and native lookup recovery", async () => {
  const base = createMemoryStorage()
  let unavailable = false
  const storage = { ...base, installationSlots: { ...base.installationSlots,
    compare: async (request: Parameters<typeof base.installationSlots.compare>[0]) => {
      const value = request.value
      const receipts = objectRecord(value) ? value.receipts : undefined
      if (unavailable && Array.isArray(receipts) && receipts.some(receipt => objectRecord(receipt) && receipt.status === "rejected")) {
        throw new Error("technical-rejection-unavailable")
      }
      return base.installationSlots.compare(request)
    },
  } }
  await scenario(world({ storage }), ({ running, installations, archive }) => Effect.gen(function* () {
    const change = yield* preparedChange(running, installations, archive)
    const denied = Promise.withResolvers<void>()
    let admissions = 0
    const admit: Parameters<Running["update"]>[0]["admit"] = facts => change.admit(facts).pipe(Effect.andThen(Effect.sync(() => {
      admissions += 1
      unavailable = true
      denied.resolve()
    })), Effect.andThen(Effect.fail(Object.assign(new Error("denied"), { code: "not-allowed" }))))
    const updating = yield* Effect.forkChild(running.update({ ...change, admit }))
    yield* Effect.promise(() => denied.promise)
    yield* TestClock.adjust("10 millis")
    const original = yield* Fiber.join(updating)
    assert.equal(original.publication, "pending")
    assert.equal(admissions, 1)
    assert.equal((yield* installations.get(key()))?.generationId, change.current.generationId)
    assert.equal(running.capture(key(), { deadline: cause.deadline }), undefined)
    unavailable = false
    const recovered = yield* running.reconcile(key(), "operation:update-close")
    assert.equal(recovered?.publication, "rejected")
    assert.equal(recovered?.reason, "not-allowed")
    assert.equal(admissions, 1, "native lookup fences the original denial without rerunning business authority")
    const outcome = yield* installations.outcome(key(), "operation:update-close")
    assert.ok(outcome && "status" in outcome)
    assert.equal(outcome.status, "rejected")
    assert.equal(outcome.payload, change.reservation.pending?.payload)
    assert.equal(yield* running.invoke(key(), "old", { input: "A" }, { cause, lifetime, admitted: () => true }), "A")
  }))
})
