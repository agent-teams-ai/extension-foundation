import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { readStoredInstallation } from "../../src/testing.ts"
import { archiveOf } from "./host-support.ts"
import { closeAreas } from "../../src/features/commands/application/use-cases/close-areas.ts"
import { rejectInstall } from "../../src/features/commands/application/use-cases/reject-install.ts"
import { applyVersion } from "../../src/features/commands/application/use-cases/apply-version.ts"
import { settle } from "../../src/features/commands/application/use-cases/settle.ts"
import type { VersionApplicationPorts } from "../../src/features/commands/application/ports/version-application.ts"
import { barrier, cause, lifetime } from "../features/running/support.ts"
import { key, reserveVersion, versionWorld, withVersion } from "./version-application-support.ts"

const objectRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

test("real native update and take-back stage once, use fresh physical slots and adopt without stop/start", async () => {
  const world = versionWorld()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    yield* wired.data.write({ key, state: "acme/a/note", subject: initial.runsAs,
      installation: { installationId: initial.installationId, generationId: initial.generationId, data: initial.data } }, { value: "saved", activity: "a" })
    const before = wired.neighbours.running.observe(key)?.executionId
    let preparations = 0, starts = 0, stops = 0
    const physical: string[] = []
    const native = wired.neighbours.running
    const ports = { ...wired, versionPreparation: { ...wired.versionPreparation, prepare: (input: Parameters<typeof wired.versionPreparation.prepare>[0]) =>
      Effect.sync(() => { preparations += 1 }).pipe(Effect.andThen(wired.versionPreparation.prepare(input))) },
      neighbours: { ...wired.neighbours, running: { ...native,
        start: (...args: Parameters<typeof native.start>) => { starts += 1; return native.start(...args) },
        stop: (...args: Parameters<typeof native.stop>) => { stops += 1; return native.stop(...args) },
        update: (input: Parameters<typeof native.update>[0]) => { physical.push(input.reservation.condition); return native.update(input) },
      } } } satisfies VersionApplicationPorts<ReturnType<typeof wired.neighbours.portsOf>, unknown, unknown>
    const first = yield* reserveVersion(fixture, world, initial, { operation: "up", version: "2.0.0", data: "set:up",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    const updated = yield* applyVersion(ports, state, first.input)
    assert.equal(updated.publication, "committed")
    assert.equal(updated.adoption, "matched")
    assert.equal(updated.ownership, "native")
    assert.notEqual(physical[0], first.input.reservation.condition, "claimStage changed the CAS condition")
    assert.equal(preparations, 1)
    assert.equal(first.admissions(), 2, "reserve and fresh commit each use the real canonical business callback")
    assert.equal(starts, 0)
    assert.equal(stops, 0)
    assert.notEqual(native.observe(key)?.executionId, before)
    const selected = yield* wired.installations.get(key)
    assert.ok(selected)
    assert.equal(state.running.get(key.plugin)?.generationId, selected.generationId)
    assert.equal(yield* native.invoke(key, "acme/a/main", { input: {} }, { cause, lifetime, admitted: () => true }), selected.digest)
    assert.equal((yield* fixture.readStateSet(key, selected.data))[0]?.value, "saved")
    assert.equal((yield* fixture.readStateSet(key, initial.data))[0]?.value, "saved")
    yield* wired.data.write({ key, state: "acme/a/note", subject: selected.runsAs,
      installation: { installationId: selected.installationId, generationId: selected.generationId, data: selected.data } }, { value: "edited", activity: "b" })
    const second = yield* reserveVersion(fixture, world, selected, { operation: "back", action: "rollback", version: initial.version, data: "set:back",
      preparation: to => ({ kind: "take-back", key, from: { manifest: first.opened.manifest, digest: selected.digest, set: selected.data },
        to, before: initial.data, keep: [] }) })
    const rolled = yield* applyVersion(ports, state, second.input)
    assert.equal(rolled.publication, "committed")
    assert.equal(rolled.adoption, "matched")
    assert.equal(preparations, 2)
    assert.equal(starts, 0)
    assert.equal(stops, 0)
    const current = yield* wired.installations.get(key)
    assert.ok(current)
    assert.equal(current.data, "set:back")
    assert.equal((yield* fixture.readStateSet(key, current.data))[0]?.value, "edited")
    assert.equal((yield* fixture.readStateSet(key, initial.data))[0]?.value, "saved")
    assert.equal((yield* fixture.readStateSet(key, selected.data))[0]?.value, "edited")
    const replay = yield* applyVersion(ports, state, second.input)
    assert.equal(replay.publication, "committed")
    assert.equal(replay.adoption, "matched")
    assert.equal(preparations, 2)
    assert.equal(second.admissions(), 2)
    assert.equal((yield* native.stop(key)).settled, true)
  }))
})

test("copying waits for actual original work before D3 stage and releases the hold after publication", async () => {
  const world = versionWorld(), slow = barrier()
  world.work.slow = () => slow.wait()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    const first = yield* Effect.forkChild(wired.neighbours.running.invoke(key, "acme/a/main", { input: { slow: true } }, { cause, lifetime, admitted: () => true }))
    yield* slow.entered
    const next = yield* reserveVersion(fixture, world, initial, { operation: "hold", version: "2.0.0", data: "set:hold",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    let stages = 0
    const ports = { ...wired, versionPreparation: { ...wired.versionPreparation, prepare: (input: Parameters<typeof wired.versionPreparation.prepare>[0]) =>
      Effect.sync(() => { stages += 1 }).pipe(Effect.andThen(wired.versionPreparation.prepare(input))) } }
    const applying = yield* Effect.forkChild(applyVersion(ports, state, next.input), { startImmediately: true })
    yield* Effect.promise(() => new Promise(setImmediate))
    assert.equal(stages, 0)
    assert.equal(wired.neighbours.running.capture(key, { deadline: (yield* Clock.currentTimeMillis) + 100 }), undefined)
    slow.release()
    assert.equal(yield* Fiber.join(first), initial.digest)
    const result = yield* Fiber.join(applying)
    assert.equal(result.publication, "committed")
    assert.equal(result.adoption, "matched")
    assert.equal(stages, 1)
    const capture = wired.neighbours.running.capture(key, { deadline: (yield* Clock.currentTimeMillis) + 100 })
    assert.ok(capture)
    yield* capture.release
  }))
})

test("pending native acquisition keeps A fenced after the copying hold ends", async () => {
  const world = versionWorld(), lookup = barrier()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    const originalExecution = wired.neighbours.running.observe(key)?.executionId
    const next = yield* reserveVersion(fixture, world, initial, { operation: "late-lookup", version: "2.0.0", data: "set:late-lookup",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    let checks = 0
    const input = { ...next.input, recheck: () => Effect.sync(() => {
      checks += 1
      if (checks === 2) world.work.beforeObserve = () => lookup.wait()
    }) }
    const applying = yield* Effect.forkChild(applyVersion(wired, state, input), { startImmediately: true })
    yield* lookup.entered
    yield* TestClock.adjust("60 seconds")
    const bounded = yield* Fiber.join(applying)
    assert.equal(bounded.publication, "pending")
    assert.equal(bounded.ownership, "native")
    const capture = wired.neighbours.running.capture(key, { deadline: (yield* Clock.currentTimeMillis) + 100 })
    if (capture !== undefined) yield* capture.release
    assert.equal(capture, undefined, "native acquisition owns the fence after the scoped copy hold released")
    assert.equal(wired.neighbours.running.observe(key)?.executionId, originalExecution)
    const stored = yield* Effect.promise(() => readStoredInstallation(world.given.storage, key))
    assert.ok(stored && objectRecord(stored.value))
    assert.equal(stored.value.generationId, initial.generationId, "only actual publication may change authoritative head")
    lookup.release()
    yield* Effect.promise(() => new Promise(setImmediate))
    const final = yield* wired.neighbours.running.reconcile(key, "late-lookup")
    assert.equal(final?.publication, "committed")
    assert.equal(final?.adoption, "matched")
    assert.equal(yield* wired.neighbours.running.invoke(key, "acme/a/main", { input: {} }, { cause, lifetime, admitted: () => true }), next.opened.digest)
  }))
})

test("a concurrent replay cannot reconstruct completed stage evidence from stageClaimed", async () => {
  const world = versionWorld(), staged = barrier()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    const next = yield* reserveVersion(fixture, world, initial, { operation: "once", version: "2.0.0", data: "set:once",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    let attempts = 0
    const ports = { ...wired, versionPreparation: { ...wired.versionPreparation, prepare: (input: Parameters<typeof wired.versionPreparation.prepare>[0]) =>
      Effect.sync(() => { attempts += 1 }).pipe(Effect.andThen(wired.versionPreparation.prepare(input)), Effect.tap(() => staged.block)) } }
    const applying = yield* Effect.forkChild(applyVersion(ports, state, next.input), { startImmediately: true })
    yield* staged.entered
    assert.equal((yield* wired.selection.observe(key)).pending?.stageClaimed, true)
    const duplicate = yield* applyVersion(ports, state, next.input)
    assert.equal(duplicate.publication, "pending")
    assert.equal(duplicate.reason, "preparation-unobserved")
    assert.equal(attempts, 1)
    assert.equal((yield* wired.selection.outcome(key, "once"))?.binding.operation, "once")
    staged.release()
    assert.equal((yield* Fiber.join(applying)).adoption, "matched")
  }))
})

test("inactive update uses canonical admitted CAS without constructing a runtime", async () => {
  const world = versionWorld()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    const next = yield* reserveVersion(fixture, world, initial, { operation: "inactive", version: "2.0.0", data: "set:inactive",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    const result = yield* applyVersion(wired, state, next.input)
    assert.equal(result.publication, "committed")
    assert.equal(result.adoption, "not-requested")
    assert.equal(result.ownership, "host")
    assert.equal(next.admissions(), 2)
    assert.equal(wired.neighbours.running.status(key), "stopped")
    assert.equal(state.running.size, 0)
    assert.equal((yield* wired.installations.get(key))?.data, "set:inactive")
  }), true)
})

test("a settled Host preparation retains its safe refusal across unknown technical rejection", async () => {
  const world = versionWorld()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial, manifest } = fixture
    const next = yield* reserveVersion(fixture, world, initial, { operation: "host-fence", version: "2.0.0", data: "set:host-fence",
      preparation: to => ({ kind: "migrate", key, from: { manifest, digest: initial.digest, set: initial.data }, to, keep: [] }) })
    let stages = 0
    world.work.beforeCompare = async request => {
      const value = request.value
      const receipts = objectRecord(value) ? value.receipts : undefined
      if (Array.isArray(receipts) && receipts.some(one => objectRecord(one) && one.status === "rejected")) {
        throw new Error("lost-host-fence")
      }
    }
    const ports = { ...wired, versionPreparation: { ...wired.versionPreparation, prepare: (input: Parameters<typeof wired.versionPreparation.prepare>[0]) => {
      stages += 1
      return wired.versionPreparation.prepare(input)
    } } }
    const progress = yield* applyVersion(ports, state, { ...next.input,
      recheck: () => Effect.fail(Object.assign(new Error("denied"), { code: "not-allowed" })) })
    assert.equal(progress.publication, "pending")
    assert.equal(progress.ownership, "host")
    assert.equal(progress.reason, "not-allowed")
    assert.equal(stages, 0)
    assert.equal(wired.neighbours.running.switchStatus(key, "host-fence"), undefined)
    world.work.beforeCompare = async () => {}
    // The Host may fence only this original finished work, retaining the same accepted facts.
    yield* rejectInstall(wired.technicalSelection, next.input.reservation, progress.reason, wired.failures.revision(key.plugin))
    const settled = yield* wired.selection.outcome(key, "host-fence")
    assert.ok(settled && "status" in settled)
    assert.equal(settled.status, "rejected")
    assert.equal(settled.payload, next.input.reservation.pending?.payload)
    assert.equal(next.admissions(), 1)
    assert.equal((yield* wired.installations.get(key))?.generationId, initial.generationId)
  }))
})

test("a clean failed selection can be repaired through admitted inactive CAS and ordinary guarded settle", async () => {
  const world = versionWorld()
  world.given.archives.set("acme/a", archiveOf(key.plugin, { version: "2.0.2", contributes: [
    { id: "acme/a/broken-clock", action: "add", target: "host/schedule", fields: { every: "invalid-duration" }, uses: [], file: "logic/write.js" },
  ] }))
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial } = fixture
    assert.equal(wired.neighbours.running.status(key), "failed")
    assert.equal(state.running.has(key.plugin), false)
    const failed = wired.neighbours.running.captureInactive(initial)
    assert.ok(failed)
    const next = yield* reserveVersion(fixture, world, initial, { operation: "repair", version: "2.0.3", data: initial.data,
      preparation: () => ({ kind: "same" }) })
    const result = yield* applyVersion(wired, state, { ...next.input, mode: "inactive" })
    assert.equal(result.publication, "committed")
    assert.equal(result.adoption, "not-requested")
    assert.equal(failed.current(), true, "the old failed registration stays inert through canonical CAS")
    const selected = yield* wired.installations.get(key)
    assert.ok(selected)
    const guard = Effect.gen(function* () {
      const fresh = yield* wired.selection.observe(key)
      if (fresh.installation?.generationId !== selected.generationId || fresh.installation.headRevision !== selected.headRevision ||
        fresh.installation.installationId !== selected.installationId || !fresh.installation.enabled) return yield* Effect.fail(wired.failures.revision(key.plugin))
    })
    yield* state.queue.withPermit(settle({ ...wired, adoptionGuard: guard }, state))
    assert.equal(failed.current(), false, "the consumed inactive proof does not follow the newly started B")
    assert.equal(state.running.get(key.plugin)?.generationId, selected.generationId)
    assert.equal(wired.neighbours.running.status(key), "running")
    assert.equal(yield* wired.neighbours.running.invoke(key, "acme/a/main", { input: {} }, { cause, lifetime, admitted: () => true }), selected.digest)
  }))
})

test("native adoption checks the live area again after awaited flow publication", async () => {
  const world = versionWorld(), flow = barrier()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial } = fixture
    const next = yield* reserveVersion(fixture, world, initial, { operation: "closing", version: "2.0.0", data: initial.data,
      preparation: () => ({ kind: "same" }) })
    let open = true, published = 0
    const ports = { ...wired, neighbours: { ...wired.neighbours,
      access: { ...wired.neighbours.access, setFlows: (...args: Parameters<typeof wired.neighbours.access.setFlows>) =>
        wired.neighbours.access.setFlows(...args).pipe(Effect.tap(() => flow.block)) },
      actions: { ...wired.neighbours.actions, prepare: (...args: Parameters<typeof wired.neighbours.actions.prepare>) => {
        const actual = wired.neighbours.actions.prepare(...args)
        return { publish: actual.publish.pipe(Effect.tap(() => Effect.sync(() => { published += 1 }))) }
      } },
    } }
    const applying = yield* Effect.forkChild(applyVersion(ports, state, { ...next.input, isCurrent: () => open }), { startImmediately: true })
    yield* flow.entered
    open = false
    flow.release()
    const result = yield* Fiber.join(applying)
    assert.equal(result.publication, "committed")
    assert.notEqual(result.adoption, "matched")
    assert.equal(published, 0)
    assert.equal(wired.neighbours.running.capture(key, { deadline: next.input.deadline }), undefined)
  }))
})

test("a successful start remains tracked when adoption is revoked before its acknowledgement", async () => {
  const world = versionWorld()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial } = fixture
    world.given.archives.set("bob/b", archiveOf("bob/b", { requires: [] }))
    const added = yield* wired.sources.packages.open("mem:bob/b", new AbortController().signal)
    yield* Effect.promise(() => wired.files.put(added))
    yield* wired.installations.create({ key: { ...key, plugin: "bob/b" }, version: added.manifest.version, digest: added.digest,
      source: "mem:bob/b", enabled: true, runsAs: initial.runsAs }, added.manifest)
    const next = yield* reserveVersion(fixture, world, initial, { operation: "post-start", version: "2.0.0", data: initial.data,
      preparation: () => ({ kind: "same" }) })
    let open = true
    const native = wired.neighbours.running
    const ports = { ...wired, neighbours: { ...wired.neighbours, running: { ...native,
      start: (...args: Parameters<typeof native.start>) => native.start(...args).pipe(Effect.tap(() => Effect.sync(() => {
        if (args[0].key.plugin === "bob/b") open = false
      }))),
    } } }
    const result = yield* applyVersion(ports, state, { ...next.input, isCurrent: () => open })
    assert.equal(result.publication, "committed")
    assert.notEqual(result.adoption, "matched")
    assert.equal(native.status({ ...key, plugin: "bob/b" }), "running")
    assert.equal(state.running.get("bob/b")?.digest, added.digest, "post-effect revocation cannot erase cleanup ownership")
    assert.equal((yield* closeAreas(native, [state])).settled, true)
    assert.equal(native.status({ ...key, plugin: "bob/b" }), "stopped")
    assert.equal(state.running.size, 0)
  }))
})

test("a pending removal prevents ordinary settlement from restarting the selected generation", async () => {
  const world = versionWorld()
  await withVersion(world, fixture => Effect.gen(function* () {
    const { wired, state, initial } = fixture
    const slot = yield* wired.selection.observe(key)
    const reservation = yield* wired.selection.reserveAdmitted(slot, {
      binding: { operation: "remove", by: initial.runsAs, action: "remove", choice: "keep" },
      installationId: initial.installationId, basis: slot.basis,
      request: { domainId: slot.domainId, attemptId: "attempt:remove", basis: slot.basis,
        expectedHead: { generationId: initial.generationId, revision: initial.headRevision },
        candidate: { generationId: wired.nextGeneration(slot)!, closureId: "removed", contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    }, () => Effect.void)
    assert.equal(reservation.pending?.binding.action, "remove")
    yield* wired.neighbours.running.stop(key)
    state.running.delete(key.plugin)
    const changed = yield* settle(wired, state)
    assert.deepEqual(changed.started, [])
    assert.equal(wired.neighbours.running.status(key), "stopped")
  }))
})
