import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { invocationGate } from "../../../src/features/running/adapters/gate.ts"

test("copying hold bounds waiters and frees capacity on interruption", { timeout: 20_000 }, async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const gate = invocationGate()
    assert.equal(yield* gate.hold(1000), true)
    const waiters: Fiber.Fiber<boolean>[] = []
    const deadline = Date.now() + 10_000
    for (let i = 0; i < 1000; i += 1) {
      waiters.push(yield* Effect.forkChild(gate.wait({}, deadline), { startImmediately: true }))
    }
    assert.equal(yield* gate.wait({}, deadline), false)
    yield* Fiber.interrupt(waiters[0]!)
    const replacement = yield* Effect.forkChild(gate.wait({}, deadline), { startImmediately: true })
    assert.equal(yield* gate.wait({}, deadline), false, "the released slot was reused")
    yield* Fiber.interrupt(replacement)
    yield* Effect.forEach(waiters.slice(1), fiber => Fiber.interrupt(fiber), { discard: true })
  })))
})
