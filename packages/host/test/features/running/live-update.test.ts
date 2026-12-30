import { admissionFor } from "./admission-support.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { nextGenerationId } from "../../../src/features/installations/index.ts"
import { barrier, cause, installation, key, lifetime, manifest, ports, scenario, world } from "./support.ts"

test("native publication retains A's actual call, then serves B without restarting its scope", async () => {
  const slow = barrier()
  const seen = world({ behaviour: async (contribution, _input, _cause, _signal, _ports, version) => {
    if (contribution === "slow") await slow.wait()
    return version
  } })
  await scenario(seen, ({ running, installations, archive, lifetimes }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const waitingOwner = running.prepareWait(key(), (yield* Clock.currentTimeMillis) + 10_000)
    assert.ok(waitingOwner)
    assert.equal(waitingOwner.current(), true)
    const originalRoot = yield* lifetimes.open(key().area, cause.root)
    const first = yield* Effect.forkChild(running.invoke(key(), "slow", {}, { cause, lifetime: originalRoot, admitted: () => true }).pipe(
      Effect.ensuring(Effect.sync(originalRoot.release))))
    yield* slow.entered
    const before = running.observe(key())?.executionId
    const slot = yield* installations.observe(key())
    const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...selection } = {
      ...initial, version: "2.0.0", digest: "sha256:second", generation: initial.generation + 1,
      generationId: nextGenerationId(slot)!, headRevision: "head:second", basis: "basis:second",
    }
    const reserved = yield* installations.reserveAdmitted(slot, {
      binding: { operation: "operation:second", by: initial.runsAs, action: "update", choice: "same" },
      installationId: initial.installationId, basis: slot.basis, selection,
      request: { domainId: slot.domainId, attemptId: "attempt:second", basis: slot.basis,
        expectedHead: { generationId: initial.generationId, revision: initial.headRevision },
        candidate: { generationId: selection.generationId, closureId: selection.digest,
          contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    }, admissionFor(initial, "operation:second"))
    assert.ok(reserved.pending?.selection)
    yield* archive.saveManifest(initial.key.area, selection.digest, { ...manifest(), version: "2.0.0" })
    const next = { ...reserved.pending.selection, revision: initial.revision, generationSequence: reserved.generationSequence }
    const change = { current: initial, next, manifest: { ...manifest(), version: "2.0.0" }, ports,
      reservation: reserved, deadline: (yield* Clock.currentTimeMillis) + 1000,
      admit: admissionFor(initial, "operation:second"),
      adopt: (selected: typeof next) => Effect.succeed(selected),
    }
    const result = yield* running.update(change)
    assert.equal(result.publication, "committed")
    assert.equal(result.adoption, "matched")
    assert.equal(waitingOwner.current(), false, "a wait tied to A cannot silently capture B")
    assert.equal(seen.acquired, 2)
    assert.equal(seen.released, 0)
    assert.notEqual(running.observe(key())?.executionId, before)
    // The existing root remains affine to A; an independent Host entry selects B.
    assert.equal(yield* running.invoke(key(), "same-root", {}, { cause, lifetime: originalRoot, admitted: () => true }), "1.0.0")
    const newCause = { ...cause, activity: "activity:new", root: "root:new" }
    const ordinary = yield* lifetimes.open(key().area, newCause.root)
    assert.equal(yield* running.invoke(key(), "new", {}, { cause: newCause, lifetime: ordinary, admitted: () => true }).pipe(
      Effect.ensuring(Effect.sync(ordinary.release))), "2.0.0")
    const replay = yield* running.update({ ...change, deadline: (yield* Clock.currentTimeMillis) + 2000 })
    assert.equal(replay.publication, "committed")
    assert.equal(replay.adoption, "matched")
    assert.equal(seen.acquired, 2)
    assert.ok(reserved.pending)
    const forged = yield* running.update({ ...change, reservation: { ...reserved, pending: {
      ...reserved.pending, binding: { ...reserved.pending.binding, choice: "different" },
    } } })
    assert.equal(forged.reason, "attempt-payload-mismatch")
    assert.equal(seen.acquired, 2)
    // The storage owner rejects a retained ID before native preparation, including after reconstruction.
    const current = yield* installations.observe(key())
    assert.ok(current.installation)
    const reused = { ...selection, generationId: initial.generationId, generation: next.generation + 1,
      headRevision: "head:reused", basis: "basis:reused" }
    const refusal = yield* Effect.flip(installations.reserveAdmitted(current, {
      binding: { operation: "operation:reused", by: initial.runsAs, action: "update", choice: "same" },
      installationId: initial.installationId, basis: current.basis, selection: reused,
      request: { domainId: current.domainId, attemptId: "attempt:reused", basis: current.basis,
        expectedHead: { generationId: next.generationId, revision: next.headRevision },
        candidate: { generationId: initial.generationId, closureId: reused.digest,
          contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    }, admissionFor(current.installation, "operation:reused")))
    assert.equal(refusal._tag, "RevisionChanged")
    assert.equal(seen.acquired, 2)
    slow.release()
    assert.equal(yield* Fiber.join(first), "1.0.0")
    yield* running.stop(key())
    assert.equal(seen.released, 2)
  }).pipe(Effect.ensuring(Effect.sync(slow.release))))
})

test("an idle source capture runs no plugin code and expires independently of actual work", async () => {
  let effects = 0
  const seen = world({ behaviour: async () => ++effects })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const captured = running.capture(key(), { deadline: (yield* Clock.currentTimeMillis) + 10 })
    assert.ok(captured)
    assert.equal(effects, 0)
    yield* TestClock.adjust("10 millis")
    assert.equal(captured.current(), false)
    const refused = yield* Effect.flip(captured("c", {}, { cause, lifetime, admitted: () => true }))
    assert.equal(refused.code, "unavailable")
    assert.equal(effects, 0)
    yield* captured.release
  }))
})

test("copying hold refuses a source capture but an unbound call waits without retaining A", async () => {
  const held = barrier()
  const seen = world()
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const holding = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
      yield* running.hold(key(), 1000)
      yield* held.block
    })), { startImmediately: true })
    yield* held.entered
    assert.equal(running.capture(key(), { deadline: cause.deadline }), undefined)
    const call = yield* Effect.forkChild(running.invoke(key(), "c", { input: "after-hold" }, { cause, lifetime, admitted: () => true }))
    held.release()
    yield* Fiber.join(holding)
    assert.equal(yield* Fiber.join(call), "after-hold")
  }).pipe(Effect.ensuring(Effect.sync(held.release))))
})

test("a wait started under the copying hold cannot adopt a replacement generation", async () => {
  const seen = world()
  await scenario(seen, ({ running, installations, archive }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    let currentAfter: (() => boolean) | undefined
    let pending: Fiber.Fiber<boolean> | undefined
    yield* Effect.scoped(Effect.gen(function* () {
      yield* running.hold(key(), 1000)
      const observed = running.prepareWait(key(), (yield* Clock.currentTimeMillis) + 10_000)
      assert.ok(observed)
      currentAfter = observed.current
      pending = yield* Effect.forkChild(observed.wait, { startImmediately: true })
      const slot = yield* installations.observe(key())
      const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...selection } = {
        ...initial, version: "2.0.0", digest: "sha256:second", generation: initial.generation + 1,
        generationId: nextGenerationId(slot)!, headRevision: "head:second", basis: "basis:second",
      }
      const reserved = yield* installations.reserveAdmitted(slot, {
        binding: { operation: "operation:held", by: initial.runsAs, action: "update", choice: "same" },
        installationId: initial.installationId, basis: slot.basis, selection,
        request: { domainId: slot.domainId, attemptId: "attempt:held", basis: slot.basis,
          expectedHead: { generationId: initial.generationId, revision: initial.headRevision },
          candidate: { generationId: selection.generationId, closureId: selection.digest,
            contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
      }, admissionFor(initial, "operation:held"))
      assert.ok(reserved.pending?.selection)
      yield* archive.saveManifest(initial.key.area, selection.digest, { ...manifest(), version: "2.0.0" })
      const next = { ...reserved.pending.selection, revision: initial.revision, generationSequence: reserved.generationSequence }
      const updated = yield* running.update({ current: initial, next, manifest: { ...manifest(), version: "2.0.0" }, ports,
        reservation: reserved, deadline: (yield* Clock.currentTimeMillis) + 1000,
        admit: admissionFor(initial, "operation:held"), adopt: (selected: typeof next) => Effect.succeed(selected) })
      assert.equal(updated.publication, "committed")
      assert.equal(updated.adoption, "matched")
    }))
    assert.ok(pending && currentAfter)
    assert.equal(yield* Fiber.join(pending), true)
    assert.equal(currentAfter(), false, "the retained wait cannot acquire B as if it were A")
    const fresh = running.capture(key(), { deadline: (yield* Clock.currentTimeMillis) + 1000 })
    assert.ok(fresh)
    yield* fresh.release
    yield* running.stop(key())
  }))
})
