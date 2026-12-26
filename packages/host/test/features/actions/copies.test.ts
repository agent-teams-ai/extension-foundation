import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { answer, callNext, fail } from "./behaviors.ts"
import { app, plugin, refresh, request, runs, setup, settle } from "./scene.ts"
import { withActions } from "./support.ts"
import type { World } from "./support.ts"

/** What a plugin that keeps and mutates a value it was given would do. */
const spoil = (value: unknown) => void Object.assign(Object(value), { title: "spoiled" })

const call = (state: World, ...plugins: readonly ReturnType<typeof plugin>[]) =>
  withActions(state, (actions) =>
    Effect.gen(function* () {
      const asked = request({ input: { title: "a" } })
      yield* refresh(actions, app(), ...plugins)
      const output = yield* actions.run(asked)
      yield* settle(state)
      return { output, input: asked.input }
    }),
  )

test("a wrapper, a check and the handler each get a copy of the input", async () => {
  const state = setup({
    "x/w/p": (invocation) => {
      spoil(invocation.input)
      return callNext(invocation, { title: "a" })
    },
    "x/c/p": (invocation) => Effect.sync(() => (spoil(invocation.input), true)),
    "acme/app/h": (invocation) => Effect.sync(() => (spoil(invocation.input), { title: "saved" })),
    "x/o/p": answer(null),
  })
  const result = await call(state, plugin("w", "wrap"), plugin("c", "check"), plugin("o", "observe"))
  assert.deepEqual(result.input, { title: "a" })
  assert.deepEqual(runs(state, "acme/app/h"), [`acme/app/h {"title":"a"}`])
  assert.deepEqual(runs(state, "x/o/p"), [`x/o/p {"input":{"title":"a"},"output":{"title":"saved"}}`])
})

test("what `next` gives is a copy: spoiling it changes nothing", async () => {
  const state = setup({
    "x/w/p": (invocation) =>
      Effect.andThen(
        Effect.tap(callNext(invocation, { title: "a" }), (output) => Effect.sync(() => spoil(output))),
        fail(),
      ),
  })
  assert.deepEqual((await call(state, plugin("w", "wrap"))).output, { title: "saved:a" })
})

test("a skipped wrapper leaves the input as it was", async () => {
  const state = setup({ "x/w/p": (invocation) => Effect.sync(() => (spoil(invocation.input), { title: "mine" })) })
  await call(state, plugin("w", "wrap"))
  assert.deepEqual(runs(state, "acme/app/h"), [`acme/app/h {"title":"a"}`])
})

test("observers get the input that the operation ran with", async () => {
  const state = setup({ "x/w/p": (invocation) => callNext(invocation, { title: "b" }), "x/o/p": answer(null) })
  await call(state, plugin("w", "wrap"), plugin("o", "observe"))
  assert.deepEqual(runs(state, "x/o/p"), [`x/o/p {"input":{"title":"b"},"output":{"title":"saved:b"}}`])
})

test("`next` called after the wrapper has answered is rejected", async () => {
  let late: ((input: { title: string }) => Promise<unknown>) | undefined
  const state = setup({
    "x/w/p": (invocation) => {
      late = invocation.next
      return Effect.succeed({ title: "mine" })
    },
  })
  await call(state, plugin("w", "wrap"))
  await assert.rejects(late?.({ title: "b" }) ?? Promise.resolve())
  assert.equal(runs(state, "acme/app/h").length, 1)
})
