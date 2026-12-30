import assert from "node:assert/strict"
import test from "node:test"
import { Context, Data, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { AdmissionFacts } from "../../../src/features/installations/contracts/selection.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { committedOf, draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
class ManagerDenied extends Data.TaggedError("ManagerDenied")<{}> {}

test("business admission checks current rights after custody wait, preserving typed denial and owner data", async () => {
  for (const phase of ["reserve", "complete"] as const) {
    const inner = createMemoryStorage()
    let compares = 0
    const storage = { ...inner, installationSlots: { ...inner.installationSlots,
      compare: (...args: Parameters<typeof inner.installationSlots.compare>) => { compares += 1; return inner.installationSlots.compare(...args) },
    } }
    await withFeature(storage, ({ installations, custody }) => Effect.provide(Effect.gen(function* () {
      yield* installations.create(installation(key.plugin), manifest)
      const other = yield* installations.create(installation("bob/notes"), { ...manifest, id: "bob/notes" })
      const initial = yield* installations.observe(key)
      const draft = draftOf(initial, phase)
      const source = phase === "reserve" ? initial : yield* installations.reserve(initial, draft)
      const entered = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const holder = yield* Effect.forkChild(custody.share(key, Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
      })))
      yield* Deferred.await(entered)
      let allowed = true
      let checks = 0
      const denied = new ManagerDenied()
      const admit = () => Effect.suspend(() => { checks += 1; return allowed ? Effect.void : Effect.fail(denied) })
      const mutation = phase === "reserve" ? installations.reserveAdmitted(source, draft, admit)
        : installations.completeAdmitted(source, committedOf(source), admit)
      const queued = yield* Effect.forkChild(Effect.flip(mutation), { startImmediately: true })
      yield* TestClock.adjust("1 millis")
      assert.equal(checks, 0, "authorization has not run before key custody admission")
      const unrelated = yield* installations.observe(other.key)
      yield* installations.reserveAdmitted(unrelated, draftOf(unrelated, "independent"), () => Effect.void)
      const before = compares
      allowed = false
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(holder)
      assert.equal(yield* Fiber.join(queued), denied)
      assert.equal(checks, 1)
      assert.equal(compares, before, "denial happens before any canonical write")
      assert.deepEqual(yield* installations.observe(key), source)
    }), TestClock.layer()))
  }
})

test("a stalled rights check times out before CAS, settles, and leaves the exact attempt available", async () => {
  for (const phase of ["reserve", "complete"] as const) {
    await withFeature(createMemoryStorage(), ({ installations }) => Effect.provide(Effect.gen(function* () {
      const initial = yield* installations.observe(key)
      const draft = draftOf(initial, phase)
      const source = phase === "reserve" ? initial : yield* installations.reserve(initial, draft)
      const entered = yield* Deferred.make<void>()
      let stopped = false
      const admit = () => Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined)
        yield* Effect.never
      }).pipe(Effect.ensuring(Effect.sync(() => { stopped = true })))
      const run = phase === "reserve" ? installations.reserveAdmitted(source, draft, admit)
        : installations.completeAdmitted(source, committedOf(source), admit)
      const pending = yield* Effect.forkChild(Effect.flip(run))
      yield* Deferred.await(entered)
      yield* TestClock.adjust("5 seconds")
      const denied = yield* Fiber.join(pending)
      assert.equal(denied._tag, "AdmissionDenied")
      if (denied._tag === "AdmissionDenied") assert.deepEqual({ reason: denied.reason, target: denied.target }, { reason: "timeout", target: key.plugin })
      assert.equal(stopped, true)
      assert.deepEqual(yield* installations.observe(key), source)
      if (phase === "reserve") yield* installations.reserveAdmitted(source, draft, () => Effect.void)
      else yield* installations.completeAdmitted(source, committedOf(source), () => Effect.void)
    }), TestClock.layer()))
  }
})

test("successful admission receives immutable exact facts; invalid inputs, original replay and rejection do not rerun it", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    const draft = draftOf(source, "first")
    const seen: AdmissionFacts[] = []
    const admit = (facts: AdmissionFacts) => Effect.sync(() => { seen.push(facts) })
    const invalid = { ...draft, request: { ...draft.request, basis: "wrong" } }
    assert.equal((yield* Effect.flip(installations.reserveAdmitted(source, invalid, admit)))._tag, "RevisionChanged")
    assert.equal(seen.length, 0)
    const reserved = yield* installations.reserveAdmitted(source, draft, admit)
    const first = seen[0]!
    assert.deepEqual(first, { key, binding: reserved.pending!.binding, installationId: reserved.pending!.installationId, request: reserved.pending!.request })
    for (const value of [first, first.key, first.binding, first.binding.by, first.request, first.request.candidate, first.request.candidate.contract]) assert.ok(Object.isFrozen(value))
    assert.notEqual(first.binding, reserved.pending!.binding)
    yield* installations.reserveAdmitted(source, draft, () => Effect.die("historical replay must not check current rights"))
    const result = committedOf(reserved)
    assert.equal((yield* Effect.flip(installations.completeAdmitted(reserved, { ...result, installation: { ...result.installation, data: "wrong" } }, admit)))._tag, "RevisionChanged")
    assert.equal(seen.length, 1)
    const selected = yield* installations.completeAdmitted(reserved, result, admit)
    assert.equal(seen.length, 2)
    assert.deepEqual(seen[1], first)
    yield* installations.completeAdmitted(reserved, result, () => Effect.die("receipt replay must not check current rights"))
    const next = yield* installations.reserveAdmitted(selected, draftOf(selected, "reject"), admit)
    const pending = next.pending!
    yield* installations.completeAdmitted(next, { receipt: {
      status: "rejected", request: pending.request, binding: pending.binding, installationId: pending.installationId,
      payload: pending.payload, previousHead: pending.request.expectedHead!, reason: "not-selected",
    } }, () => Effect.die("an exact rejection cannot be blocked by revoked business rights"))
    assert.equal(seen.length, 3)
  }))
})

class Manager extends Context.Service<Manager, { readonly allowed: boolean }>()("test/admission-manager") {}

test("the required business callback preserves its service dependency and caller error", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    const draft = draftOf(source, "service")
    const denied = new ManagerDenied()
    const guarded = installations.reserveAdmitted(source, draft, () => Effect.flatMap(Manager,
      manager => manager.allowed ? Effect.void : Effect.fail(denied)))
    // @ts-expect-error A business admission's required service cannot disappear.
    const missingEnvironment: Effect.Effect<unknown, unknown> = guarded
    void missingEnvironment
    // @ts-expect-error A business transition cannot omit its admission callback.
    if (false) installations.reserveAdmitted(source, draft)
    // @ts-expect-error Publication cannot omit its admission callback either.
    if (false) installations.completeAdmitted(source, committedOf(source))
    const failure = yield* guarded.pipe(Effect.provideService(Manager, { allowed: false }), Effect.flip)
    assert.equal(failure, denied)
    yield* guarded.pipe(Effect.provideService(Manager, { allowed: true }))
  }))
})
