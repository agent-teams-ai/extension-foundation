import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { neighbours, prepareFeature, Roots } from "./support.ts"

test("the module composes over actions, access and capabilities", async () => {
  const result = await prepareFeature(neighbours())
  assert.equal(result.status, "prepared")
})

test("a failing provider leaves nothing built", async () => {
  const result = await prepareFeature(neighbours(), Effect.fail(new Error("no access")))
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, result.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")
})
