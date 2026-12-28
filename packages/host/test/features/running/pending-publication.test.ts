import { selectionStore } from "../../../src/features/running/composition/selection-store.ts"
import { admissionFor } from "./admission-support.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { openRuntime } from "../../../src/features/running/adapters/runtime.ts"
import { openInstanceOwner } from "../../../src/features/running/adapters/instance-owner.ts"
import { failures } from "../../../src/features/running/composition/failures.ts"
import type { Build } from "../../../src/features/running/application/ports/instance.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { nextGenerationId } from "../../../src/features/installations/index.ts"
import { barrier, installation, key, manifest, scenario, world } from "./support.ts"

test("lost publication reply returns pending, then recovers exact receipt without another switch", async () => {
  await scenario(world(), ({ installations }) => Effect.gen(function* () {
    const context = yield* Effect.context()
    const initial = yield* installations.create(installation(), manifest())
    const observed = yield* installations.observe(key())
    const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...selection } = {
      ...initial, generation: initial.generation + 1, version: "2.0.0", digest: "sha256:pending",
      generationId: nextGenerationId(observed)!, headRevision: "head:pending", basis: "basis:pending",
    }
    const domainId = initial.domainId
    const slot = yield* installations.reserveAdmitted(observed, {
      binding: { operation: "operation:pending", by: initial.runsAs, action: "update", choice: "same" },
      installationId: initial.installationId, basis: observed.basis, selection,
      request: { domainId, attemptId: "attempt:pending", basis: observed.basis,
        expectedHead: { generationId: initial.generationId, revision: initial.headRevision },
        candidate: { generationId: selection.generationId, closureId: selection.digest,
          contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    }, admissionFor(initial, "operation:pending"))
    assert.ok(slot.pending?.selection)
    const next = { ...slot.pending.selection, revision: initial.revision, generationSequence: slot.generationSequence }
    let commits = 0
    let acquired = 0
    let released = 0
    const reply = barrier()
    const completeAdmitted: typeof installations.completeAdmitted = (slot, result, admit) =>
      installations.completeAdmitted(slot, result, admit).pipe(Effect.andThen(Effect.sync(() => { commits += 1 })), Effect.andThen(reply.block),
        Effect.andThen(Effect.fail(new StorageFailed({ cause: "lost-reply" }))))
    const storage = { ...installations, completeAdmitted }
    const build = (answer: string) => Effect.gen(function* () {
      yield* Effect.acquireRelease(Effect.sync(() => { acquired += 1 }), () => Effect.sync(() => { released += 1 }))
      return { invoke: async () => answer }
    })
    const openOwner = (program: Build) => openInstanceOwner(program, context, failures)
    const owner = openOwner(build("A"))
    const instance = yield* Effect.promise(owner.prepare)
    const runtime = openRuntime({ value: initial, domainId, generationId: initial.generationId,
      headRevision: initial.headRevision, basis: initial.basis, digest: initial.digest,
      owner, instance, build: build("A"), abandoned: new Set(), context, failures, installations: selectionStore(storage), openOwner })
    const update = yield* Effect.forkChild(runtime.update({ admit: admissionFor(initial, "operation:pending"), current: initial, slot, next, build: build("B"), activate: () => {},
      deadline: (yield* Clock.currentTimeMillis) + 10, adopt: selected => Effect.succeed(selected) }))
    yield* reply.entered
    yield* TestClock.adjust("10 millis")
    assert.equal((yield* Fiber.join(update)).publication, "pending")
    assert.equal(runtime.capture(Number.MAX_SAFE_INTEGER), undefined)
    const recovered = yield* runtime.reconcile("operation:pending")
    assert.equal(recovered?.publication, "committed")
    assert.equal(recovered?.adoption, "matched")
    assert.equal(commits, 1)
    assert.equal(acquired, 2)
    reply.release()
    yield* Effect.promise(() => runtime.close())
    assert.equal(released, 2)
  }))
})
