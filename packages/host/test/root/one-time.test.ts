import assert from "node:assert/strict"
import test from "node:test"
import type { CapabilityInfo } from "../../src/index.ts"
import { ann, code } from "./host-support.ts"
import { bound, fixture, info, installed, only, opened, post } from "./permission-support.ts"

const refusedOnceThenSession = async (capability: CapabilityInfo) => {
  const given = fixture(bound, { capability })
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
  await refusedOnceThenSession(info)
})

test("an optional field that is not known counts like a required one", async () => {
  await refusedOnceThenSession({ ...info, input: { ...info.input, required: ["project"] } })
})

test("a check that knows the whole input may be answered once, and the real call takes that answer", async () => {
  const input = { type: "object", properties: { project: { type: "string" } }, required: ["project"] } as const
  const given = fixture(bound, { capability: { ...info, input }, add: ({ projectId }) => ({ project: projectId }) })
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
