import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import { answer } from "./behaviors.ts"
import { contribution, manifest } from "./manifests.ts"
import { app, codes, op, plugin, refresh, request, runs, setup, settle } from "./scene.ts"
import { cause, withActions } from "./support.ts"
import type { World } from "./support.ts"

const data = { type: "object", properties: {} } as const
const event = "acme/app/ping"

const listeners = (count: number) =>
  manifest("x/l", {
    contributes: Array.from({ length: count }, (_, index) => contribution(`x/l/on${index}`, "observe", event)),
  })

const gated = (state: World, count: number, gate: Deferred.Deferred<void>) => {
  for (let index = 0; index < count; index += 1) {
    state.handlers.set(`x/l/on${index}`, () => Deferred.await(gate))
  }
}

const ping = (id = 1) => ({ name: event, id: String(id), data: {} })

test("four deliveries of an area run at once, and a hanging one ends at its deadline", async () => {
  const state = setup()
  state.events.push({ id: event, data })
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      gated(state, 5, yield* Deferred.make<void>())
      yield* refresh(actions, listeners(5))
      yield* actions.emit("team", ping(), cause())
      yield* settle(state)
      assert.equal(state.journal.length, 4)
      yield* TestClock.adjust("5 minutes")
      yield* settle(state)
    }),
  )
  assert.equal(state.journal.length, 5)
  assert.deepEqual(codes(state).slice(0, 4), Array.from({ length: 4 }, () => "observer-failed"))
})

test("an operation with a full queue succeeds and records `deliveries-limited`", async () => {
  const state = setup({ "x/o/p": answer(null) })
  state.events.push({ id: event, data })
  const result = await withActions(state, (actions) =>
    Effect.gen(function* () {
      gated(state, 1, yield* Deferred.make<void>())
      yield* refresh(actions, app(), listeners(1), plugin("o", "observe"))
      for (let index = 0; index <= 1_000; index += 1) {
        yield* actions.emit("team", ping(index), cause({ root: `r${index}` }))
        if (index === 0) {
          yield* settle(state)
        }
      }
      return yield* actions.run(request())
    }),
  )
  assert.deepEqual(result, { title: "saved:a" })
  assert.deepEqual(codes(state), ["deliveries-limited"])
})

test("the root of a running operation keeps its cascade counter", async () => {
  const state = setup()
  state.events.push({ id: event, data })
  const refused: string[] = []
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      state.handlers.set("x/l/on0", () => Effect.void)
      state.handlers.set("acme/app/h", (_invocation, from) =>
        Effect.gen(function* () {
          // Each delivery ends before the next one: only the running operation holds the root.
          for (let index = 0; index <= 1_000; index += 1) {
            yield* actions.emit("team", ping(index), from).pipe(Effect.catch((error) => Effect.sync(() => refused.push(error.code))))
            yield* Effect.yieldNow
            yield* Effect.yieldNow
          }
          return { title: "done" }
        }),
      )
      yield* refresh(actions, app(), listeners(1))
      yield* actions.run(request({ target: op }))
    }),
  )
  assert.deepEqual(refused, ["cascade-limit"])
})

test("at most eight checks run at once, all of them in the end", async () => {
  const state = setup()
  const names = Array.from({ length: 9 }, (_, index) => `c${index}`)
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<void>()
      for (const name of names) {
        state.handlers.set(`x/${name}/p`, () => Effect.as(Deferred.await(gate), true))
      }
      yield* refresh(actions, app(), ...names.map((name) => plugin(name, "check")))
      const fiber = yield* Effect.forkChild(actions.run(request()))
      yield* settle(state)
      assert.equal(state.journal.length, 8)
      yield* Deferred.succeed(gate, undefined)
      yield* settle(state)
      assert.equal(runs(state, "acme/app/h").length, 1)
      assert.equal(fiber.pollUnsafe()?._tag, "Success")
    }),
  )
})

test("a refusal longer than 500 characters is a broken check", async () => {
  const state = setup({ "x/c/p": answer({ refuse: "x".repeat(501) }) })
  const error = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, app(), plugin("c", "check"))
      return yield* Effect.flip(actions.run(request()))
    }),
  )
  assert.deepEqual(error.detail, { reason: "refused", refusals: [{ contribution: "x/c/p", text: "check failed" }] })
})
