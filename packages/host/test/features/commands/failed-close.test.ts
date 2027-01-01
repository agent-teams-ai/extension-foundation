import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { closeAreas } from "../../../src/features/commands/application/use-cases/close-areas.ts"
import { createAreaState } from "../../../src/features/commands/application/records/area-state.ts"
import type { Running } from "../../../src/features/commands/application/ports/runtime.ts"

test("close observes the actual failed owner and retains its identity until physical settlement", async () => {
  const state = createAreaState("work", () => "unused")
  state.failed.set("a/plugin", "digest")
  let settled = false
  const stopped: string[] = []
  const running: Running<unknown> = { start: () => Effect.die("must not construct a replacement"),
    stop: (key) => Effect.sync(() => { stopped.push(key.plugin); return { complete: settled, settled, debts: settled ? [] : [{ kind: "failed-owner-pending" }] } }) }
  const first = await Effect.runPromise(closeAreas(running, [state]))
  assert.equal(first.settled, false)
  assert.equal(state.failed.has("a/plugin"), true)
  settled = true
  assert.equal((await Effect.runPromise(closeAreas(running, [state]))).settled, true)
  assert.equal(state.failed.has("a/plugin"), false)
  assert.deepEqual(stopped, ["a/plugin", "a/plugin"])
})
