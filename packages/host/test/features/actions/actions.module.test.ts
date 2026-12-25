import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { Feature, eventsValue, prepareActions, world } from "./support.ts"

test("the actions module composes over its neighbours and closes, also during construction", async () => {
  const result = await prepareActions(world())
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const layer = result.prepared.layer(Feature, { inputs: { events: eventsValue([]) } })
  assert.equal((await Effect.runPromise(Effect.exit(Effect.provide(Feature, layer))))._tag, "Success")
  await Effect.runPromise(
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(Effect.provide(Feature, layer))
      yield* Fiber.interrupt(fiber)
    }),
  )
})
