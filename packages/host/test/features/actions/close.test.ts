import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { contribution, manifest } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { World } from "./support.ts"
import type { Actions } from "../../../src/features/actions/contracts/actions.ts"

const choices = { revision: 1, picked: {}, order: {} }
const event = "acme/app/ping"
const listener = manifest("x/a", { contributes: [contribution("x/a/on", "observe", event)] })

/** Publishes three events to a listener that never ends, then does `before` and closes; returns logs and state. */
const closedAfter = async (
  prepare: (state: World) => void,
  before: (actions: Actions) => Effect.Effect<unknown> = () => Effect.void,
): Promise<{ readonly logged: readonly unknown[]; readonly waiting: number }> => {
  const state = world()
  state.events.push({ id: event, data: { type: "object" } })
  state.handlers.set("x/a/on", () => Effect.never)
  prepare(state)
  const logged: unknown[] = []
  await withActions(
    state,
    (actions) =>
      Effect.gen(function* () {
        yield* actions.refresh("team", active(listener), choices, new Set())
        for (const id of ["1", "2", "3"]) {
          yield* Effect.orDie(actions.emit("team", { name: event, id, data: {} }, cause()))
        }
        for (let turn = 0; turn < 200; turn += 1) {
          yield* Effect.yieldNow
        }
        yield* before(actions)
      }),
    (message) => void logged.push(message),
  )
  return { logged, waiting: state.store.records("events").length }
}

test("closing keeps the queued deliveries in storage", async () => {
  assert.deepEqual(await closedAfter(() => {}), { logged: [], waiting: 3 })
})

test("a delivery for a stopped plugin that the plan still counts on is kept", async () => {
  assert.deepEqual(await closedAfter((state) => void state.stopped.add("x/a")), { logged: [], waiting: 3 })
})

test("a delivery is removed when the plan no longer counts on the listener", async () => {
  const closed = await closedAfter(
    (state) => void state.stopped.add("x/a"),
    (actions) =>
      Effect.gen(function* () {
        yield* actions.refresh("team", active(), choices, new Set())
        for (let turn = 0; turn < 200; turn += 1) {
          yield* Effect.yieldNow
        }
      }),
  )
  assert.deepEqual(closed, { logged: [], waiting: 0 })
})
