import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { noChoices, prepareFeature, withGraph } from "./support.ts"

test("the module composes without dependencies and keeps no state", async () => {
  const result = await prepareFeature()
  assert.equal(result.status, "prepared")
  const answers = await withGraph((graph) =>
    Effect.map(Effect.all([graph.build([], noChoices), graph.build([], noChoices)]), ([first, second]) => [
      first !== second,
      first.cycles(),
    ]),
  )
  assert.deepEqual(answers, [true, { complete: true, items: [] }])
})
