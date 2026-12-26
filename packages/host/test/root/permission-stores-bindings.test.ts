import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../src/testing.ts"
import { grantsBindings } from "../bindings/grants.ts"
import { questionsBindings } from "../bindings/questions.ts"
import { prepareFeature as prepareGrants } from "../features/grants/support.ts"
import { faults, prepareFeature as prepareQuestions, rights } from "../features/questions/support.ts"

const bound = (bindings: readonly { readonly consumerImplementationId: string; readonly slotId: string; readonly providerImplementationIds: readonly string[] }[], consumer: string) =>
  bindings
    .filter(({ consumerImplementationId }) => consumerImplementationId === `extension-foundation/host/${consumer}/default`)
    .flatMap((binding) =>
      binding.providerImplementationIds.map((provider) => ({ module: binding.consumerImplementationId, slot: binding.slotId, provider })),
    )
    .toSorted((left, right) => left.slot.localeCompare(right.slot))

test("the grants module is bound as written by hand", async () => {
  const result = await prepareGrants(Effect.succeed(createMemoryStorage()))
  assert.equal(result.status, "prepared")
  if (result.status === "prepared") {
    assert.deepEqual(bound(result.composition.plan.bindings, "grants"), grantsBindings)
  }
})

test("the questions module is bound as written by hand", async () => {
  const result = await prepareQuestions(Effect.succeed({ ...faults(createMemoryStorage()), rights }))
  assert.equal(result.status, "prepared")
  if (result.status === "prepared") {
    assert.deepEqual(bound(result.composition.plan.bindings, "questions"), questionsBindings)
  }
})
