import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { runningDeclaration } from "../../../src/features/running/composition/running.declaration.ts"
import { runningBindings } from "../../bindings/running.ts"
import { checkBindings } from "../../bindings/wiring.ts"
import { barrier, cause, factoryDeclaration, installation, key, manifest, ports, prepareRunning, scenario, world } from "./support.ts"

test("running takes its instance factory from the composition", async () => {
  const result = await prepareRunning(world())
  if (result.status !== "prepared") {
    assert.fail("running does not compose")
  }
  checkBindings(result.composition, [runningDeclaration, factoryDeclaration], {
    bindings: runningBindings.map((row) => ({ ...row, provider: factoryDeclaration.implementationId })),
    roots: [runningDeclaration.implementationId],
    unused: { "extension-foundation/host/running": runningDeclaration.implementationId },
  })
})

test("closing the module stops all plugins together, a hung one holds nobody longer than 5 seconds", async () => {
  const gate = barrier()
  const seen = world({ behaviour: () => gate.wait() })
  await scenario(seen, ({ running, close }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      yield* running.start(installation("bob/history"), manifest(), ports)
      const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "c", {}, cause)))
      yield* gate.entered
      const closing = yield* Effect.forkChild(close, { startImmediately: true })
      assert.equal(running.status(key("bob/history")), "stopping")
      const late = yield* Effect.flip(running.start(installation("eve/new"), manifest(), ports))
      assert.equal(late.reason, "stopping")
      yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(closing)
      assert.equal((yield* Fiber.join(call)).code, "cancelled")
      assert.equal(running.status(key()), "stopped")
      gate.release()
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

// A recorded seed: a failing ordering is repeated by the same number.
const SEED = 20_261_225
const randomFrom = (seed: number) => () => {
  seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
  return seed / 2 ** 32
}

test("100 orderings of start, stop and invoke leave nothing open", async () => {
  const random = randomFrom(SEED)
  for (let round = 0; round < 100; round += 1) {
    const seen = world({ behaviour: async (_c, invocation) => invocation.input })
    await scenario(seen, ({ running }) =>
      Effect.gen(function* () {
        const fibers = []
        for (let step = 0; step < 12; step += 1) {
          const pick = Math.floor(random() * 3)
          const operation: Effect.Effect<unknown, unknown> =
            pick === 0
              ? running.start(installation(), manifest(), ports)
              : pick === 1
                ? running.stop(key())
                : running.invoke(key(), "c", { input: step }, cause)
          fibers.push(yield* Effect.forkChild(Effect.asVoid(Effect.exit(operation)), { startImmediately: random() < 0.5 }))
          if (random() < 0.3) {
            yield* Effect.yieldNow
          }
        }
        yield* Fiber.joinAll(fibers)
      }),
    )
    assert.equal(seen.acquired, seen.released, `seed ${SEED}, round ${round}`)
  }
})
