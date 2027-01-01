import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { createLifetimes } from "../../../src/features/root-lifetime/application/records/lifetimes.ts"

const world = () => {
  const queued: Effect.Effect<void>[] = []
  const retired: string[] = []
  const recovered: { area: string; pending: readonly string[]; owner: string }[] = []
  const book = createLifetimes<never>({
    grants: {
      retireRoot: (area, root) => Effect.sync(() => { retired.push(`${area}/${root}`) }),
      recoverRoots: (area, pending, owner) => Effect.sync(() => { recovered.push({ area, pending, owner }) }),
    },
    session: { exclusiveOwner: Effect.succeed("exclusive-profile") },
    dispatch: (work) => { queued.push(work) },
  })
  return { ...book, queued, retired, recovered }
}

test("restore precedes admission and pending deliveries retain actual descendants", async () => {
  const { port, queued, retired, recovered } = world()
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const opening = yield* Effect.forkChild(port.open("a", "root"), { startImmediately: true })
    assert.equal(queued.length, 0)
    port.hold("a", "root", 1, { restored: 7, plugins: ["plugin"] })
    assert.equal(port.snapshot().settled, true, "durable delivery persistence has its existing Actions owner")
    yield* port.restored("a", true)
    assert.deepEqual(recovered, [{ area: "a", pending: ["root"], owner: "exclusive-profile" }])
    const outer = yield* Fiber.join(opening)
    const actual = outer.retain()
    assert.equal(port.snapshot().settled, false)
    assert.equal(actual.identity, outer.identity)
    outer.release()
    port.release("a", "root", 1)
    assert.equal(queued.length, 0)
    assert.deepEqual(port.statistics("a", "root"), { total: 7, plugins: ["plugin"] })
    actual.release()
    assert.equal(port.snapshot().settled, false, "retirement acknowledgement is still outstanding")
    assert.equal(queued.length, 1)
    assert.throws(actual.retain, { code: "root-lifetime.closed" })
    yield* queued[0]!
    assert.equal(port.snapshot().settled, true)
    assert.deepEqual(retired, ["a/root"])
    actual.release()
    assert.equal(queued.length, 1)
  })))
})

test("a final retain and retirement serialize, and close never releases outstanding work", async () => {
  const { port, close, queued } = world()
  await Effect.runPromise(Effect.gen(function* () {
    yield* port.restored("a", true)
    const lease = yield* port.open("a", "root")
    const retained = lease.retain()
    lease.release()
    assert.equal(queued.length, 0)
    close()
    close()
    assert.throws(retained.retain, { code: "root-lifetime.closed" })
    retained.release()
    assert.equal(queued.length, 0)
  }))
})

test("a pending retirement does not make another root await the old writer", async () => {
  const work: Effect.Effect<void>[] = []
  const book = createLifetimes<never>({
    grants: { retireRoot: () => Effect.never, recoverRoots: () => Effect.void },
    session: { exclusiveOwner: Effect.succeed("exclusive") },
    dispatch: (effect) => { work.push(effect) },
  })
  await Effect.runPromise(Effect.gen(function* () {
    yield* book.port.restored("a", true)
    const first = yield* book.port.open("a", "first")
    first.release()
    assert.equal(work.length, 1)
    const second = yield* book.port.open("a", "second")
    assert.notEqual(second.identity, first.identity)
    assert.equal(book.port.snapshot().settled, false)
    second.release()
    book.close()
  }))
})

test("retirement observation enlists queued writers before dispatch and survives observer cancellation", async () => {
  const { port, queued, retired, close } = world()
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    yield* port.restored("a", true)
    const root = yield* port.open("a", "root")
    // Active leases must not make shutdown await a callback that needs Running.stop.
    yield* port.awaitRetirements
    assert.equal(port.snapshot().settled, false)
    root.release()
    assert.equal(queued.length, 1)
    let observed = false
    const waiting = port.awaitRetirements.pipe(Effect.tap(() => Effect.sync(() => { observed = true })))
    const canceled = yield* Effect.forkChild(waiting, { startImmediately: true })
    assert.equal(observed, false, "the writer has been queued but has not started")
    yield* Fiber.interrupt(canceled)
    assert.equal(port.snapshot().settled, false)
    const second = yield* Effect.forkChild(waiting, { startImmediately: true })
    assert.equal(observed, false)
    yield* queued[0]!
    yield* Fiber.join(second)
    assert.equal(observed, true)
    assert.deepEqual(retired, ["a/root"])
    assert.equal(queued.length, 1, "observation never issues a second retirement")
    assert.equal(port.snapshot().settled, true)
    close()
  })))
})

test("a completed failed retirement remains visible debt without an observation retry", async () => {
  const queued: Effect.Effect<void>[] = []
  let writes = 0
  const { port, close } = createLifetimes<string>({
    grants: { retireRoot: () => Effect.suspend(() => { writes += 1; return Effect.fail("write-failed") }), recoverRoots: () => Effect.void },
    session: { exclusiveOwner: Effect.succeed("exclusive-profile") },
    dispatch: work => { queued.push(work) },
  })
  await Effect.runPromise(Effect.gen(function* () {
    yield* port.restored("a", true)
    const root = yield* port.open("a", "root")
    root.release()
    yield* queued[0]!
    yield* port.awaitRetirements
    yield* port.awaitRetirements
    assert.equal(writes, 1)
    assert.deepEqual(port.snapshot(), { complete: false, settled: false,
      debts: [{ kind: "root-retirement-pending", area: "a", root: "root", pending: 0 }],
    })
    close()
  }))
})
