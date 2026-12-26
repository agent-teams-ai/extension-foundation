import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { noChoices, prepareFeature, withSummary } from "./support.ts"

test("the module composes and keeps no state", async () => {
  const result = await prepareFeature([])
  assert.equal(result.status, "prepared")
  const answers = await withSummary([], (summary) =>
    Effect.sync(() => [summary.of([], noChoices).size, summary.of([], noChoices) !== summary.of([], noChoices)]),
  )
  assert.deepEqual(answers, [0, true])
})
