import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { answer, callNext, titled } from "./behaviors.ts"
import { app, codes, plugin, refresh, request, runs, setup, settle } from "./scene.ts"
import { cause, withActions } from "./support.ts"
import type { World } from "./support.ts"

/** A wrapper that hangs once its `next` has settled. */
const hanging = (state: World, id: string, settled: Deferred.Deferred<void>) =>
  state.handlers.set(id, (invocation) =>
    callNext(invocation, { title: titled(invocation.input) }).pipe(
      Effect.ignore,
      Effect.andThen(Deferred.succeed(settled, undefined)),
      Effect.andThen(Effect.never),
    ),
  )

const rows = [
  { name: "with a result", refuse: false, wrappers: ["a"], deadline: 10_000, wait: "2 seconds" },
  { name: "with a refusal", refuse: true, wrappers: ["a"], deadline: 10_000, wait: "2 seconds" },
  { name: "with two hanging wrappers", refuse: false, wrappers: ["a", "b"], deadline: 10_000, wait: "4 seconds" },
  { name: "with 0.5 s left", refuse: false, wrappers: ["a"], deadline: 500, wait: "500 millis" },
] as const

for (const row of rows) {
  test(`wrapper 8: a hang after \`next\` keeps the known outcome ${row.name}`, async () => {
    const state = setup(row.refuse ? { "x/c/p": answer({ refuse: "no" }) } : {})
    const exit = await withActions(state, (actions) =>
      Effect.gen(function* () {
        const settled = yield* Deferred.make<void>()
        for (const name of row.wrappers) {
          hanging(state, `x/${name}/p`, settled)
        }
        const checks = row.refuse ? [plugin("c", "check")] : []
        yield* refresh(actions, app(), ...row.wrappers.map((name) => plugin(name, "wrap")), ...checks)
        const call = actions.run(request({ cause: cause({ deadline: row.deadline }) }))
        const fiber = yield* Effect.forkChild(Effect.exit(call))
        yield* Deferred.await(settled)
        // Each wrapper gets its grace after its own `next`, one after another.
        for (let step = 0; step < 4; step += 1) {
          yield* settle(state)
          yield* TestClock.adjust(row.wrappers.length === 2 ? "1 second" : row.wait)
          if (step === 0 && row.deadline < 2_000) {
            // The grace never passes the deadline.
            yield* settle(state)
            assert.notEqual(fiber.pollUnsafe(), undefined)
          }
        }
        return yield* Fiber.join(fiber)
      }),
    )
    if (row.refuse) {
      assert.equal(exit._tag, "Failure")
      assert.match(JSON.stringify(exit), /refused/)
    } else {
      assert.deepEqual(exit._tag === "Success" ? exit.value : exit, { title: "saved:a" })
    }
    assert.equal(runs(state, "acme/app/h").length, row.refuse ? 0 : 1)
    assert.deepEqual(codes(state), row.wrappers.map(() => "wrapper-failed"))
  })
}

test("a deadline that has passed answers `timeout` and starts nothing", async () => {
  const state = setup()
  const error = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, app())
      yield* TestClock.adjust("10 seconds")
      return yield* Effect.flip(actions.run(request()))
    }),
  )
  assert.equal(error.code, "timeout")
  assert.deepEqual(error.detail, { contributions: [] })
  assert.deepEqual(state.journal, [])
})
