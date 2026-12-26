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

/** Publishes three events to a listener that never ends, then does `before` and closes. */
const closedAfter = async (
  prepare: (state: World) => void,
  before: (actions: Actions) => Effect.Effect<unknown> = () => Effect.void,
): Promise<readonly unknown[]> => {
  const state = world()
  state.events.push({ id: event, data: { type: "object" } })
  state.handlers.set("x/a/on", () => Effect.never)
  prepare(state)
  const logged: unknown[] = []
  await withActions(
    state,
    (actions) =>
      Effect.gen(function* () {
        yield* actions.refresh("team", active(listener), choices)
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
  return logged
}

const warning = (count: number) => [["deliveries dropped at close", { count }]]

test("closing warns how many queued deliveries are dropped", async () => {
  assert.deepEqual(await closedAfter(() => {}), warning(2))
})

test("a delivery skipped for a stopped plugin that the plan still counts on is dropped too", async () => {
  assert.deepEqual(await closedAfter((state) => void state.stopped.add("x/a")), warning(3))
})

test("nothing is dropped when the plan no longer counts on the listener", async () => {
  const logged = await closedAfter(
    (state) => void state.stopped.add("x/a"),
    (actions) => actions.refresh("team", active(), choices),
  )
  assert.deepEqual(logged, [])
})
