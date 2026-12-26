import assert from "node:assert/strict"
import test from "node:test"
import type { CapabilityInfo } from "../../src/index.ts"
import { ann, code } from "./host-support.ts"
import { bound, fixture, info, installed, only, opened, post } from "./permission-support.ts"

const refusedOnceThenSession = async (capability: CapabilityInfo, options: Parameters<typeof fixture>[1] = {}) => {
  const given = fixture(bound, { ...options, capability })
  const { host, area } = await opened(given)
  await installed(area)
  assert.equal(await code(post(area)), "denied")
  const question = await only(area)
  assert.equal(question.canAnswerOnce, false)
  assert.deepEqual(question.items.map((item) => item.input), [undefined])
  assert.equal(await code(area.answer(question, "once", ann)), "invalid-value")
  await area.answer(question, "session", ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(given.sent.length, 1)
  await host.close()
}

test("a check before the start that does not know the whole input offers no one-time answer", async () => {
  await refusedOnceThenSession({ ...info, input: { ...info.input, additionalProperties: false } })
})

test("an optional field that is not known counts like a required one", async () => {
  await refusedOnceThenSession({ ...info, input: { ...info.input, required: ["project"], additionalProperties: false } })
})

const closedInput = {
  type: "object", properties: { project: { type: "string" } }, required: ["project"], additionalProperties: false,
} as const

test("an open, patterned or composed schema does not prove the final input before the call", async (t) => {
  const { additionalProperties: _closed, ...open } = closedInput
  const schemas: readonly { readonly name: string; readonly input: CapabilityInfo["input"] }[] = [
    { name: "omitted additionalProperties", input: open },
    { name: "open additionalProperties", input: { ...open, additionalProperties: true } },
    { name: "schema additionalProperties", input: { ...open, additionalProperties: { type: "string" } } },
    { name: "patternProperties", input: { ...closedInput, patternProperties: { "^text$": { type: "string" } } } },
    { name: "anyOf", input: { ...closedInput, anyOf: [{ required: ["project"] }] } },
    { name: "allOf", input: { ...closedInput, allOf: [{ required: ["project"] }] } },
    { name: "oneOf", input: { ...closedInput, oneOf: [{ required: ["project"] }] } },
    { name: "reference", input: { ...closedInput, $ref: "#/$defs/input", $defs: { input: closedInput } } },
  ]
  for (const { name, input } of schemas) {
    await t.test(name, () => refusedOnceThenSession({ ...info, input }, { add: ({ projectId }) => ({ project: projectId }) }))
  }
})

test("a check that knows the whole input may be answered once, and the real call takes that answer", async () => {
  const given = fixture(bound, { capability: { ...info, input: closedInput }, add: ({ projectId }) => ({ project: projectId }) })
  const { host, area } = await opened(given)
  await installed(area)
  assert.equal(await code(post(area)), "denied")
  const shown = await only(area)
  assert.equal(shown.canAnswerOnce, true)
  await area.answer(shown, "once", ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(given.sent.length, 1)
  assert.equal(await code(post(area)), "denied")
  await host.close()
})
