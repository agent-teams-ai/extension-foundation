import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core"
import { readPlan } from "../../src/trial/plan.ts"
import { answerProblems, answerSource, sample } from "../../src/trial/answers.ts"
import { trialAnswer } from "../../src/trial/report.ts"
import type { TrialStep } from "../../src/trial/types.ts"

const info = { id: "app/projects.read", effect: "read" as const, contract: "contract", input: {}, output: {} }

test("trial values stay tagged, sequences repeat the last response and malformed choices refuse before invocation", () => {
  const parsed = readPlan({ answers: { "app/projects.read": { sequence: [{ value: [1, 2] }, { value: { code: "saved" } }, { refusal: "limited" }] } } })
  assert.ok("plan" in parsed)
  const answer = answerSource(parsed.plan, [info])
  assert.deepEqual(answer(info.id), { value: [1, 2], answered: "plan" })
  assert.deepEqual(answer(info.id).value, { code: "saved" })
  for (let index = 0; index < 2; index++) assert.throws(() => answer(info.id), (error: unknown) => error instanceof CallError && error.code === "limited")
  for (const invalid of [{ sequence: [] }, { value: null, refusal: "denied" }, { refusal: "denied", other: 1 }]) {
    const result = readPlan({ answers: { [info.id]: invalid } })
    assert.ok("problems" in result)
    assert.match(result.problems[0]?.at ?? "", /answers/u)
  }
  assert.ok("problems" in readPlan({ steps: [{ call: "x", input: {}, emit: "y", data: {} }] }))
})

test("trial plan output validation refuses unknown capabilities and wrong schemas without a response call", () => {
  const parsed = readPlan({ answers: { [info.id]: { value: [1] }, unknown: { value: null } } })
  assert.ok("plan" in parsed)
  assert.deepEqual(answerProblems(parsed.plan, [{ ...info, output: { type: "string" } }]).map(({ code }) => code), ["plan-output", "plan-capability"])
  assert.throws(() => answerSource(parsed.plan, [])("host/http.request"), (error: unknown) =>
    error instanceof CallError && error.code === "denied" && typeof error.detail === "object" && error.detail !== null && "reason" in error.detail && error.detail.reason === "no-answer-in-plan")
})

test("a bounded trial report retains its first failed step and whole JSON values", () => {
  const step: TrialStep = { ok: false, at: "steps[0]", code: "denied", questions: [], capabilities: [], state: [], diagnostics: [] }
  const answer = trialAnswer({ answers: {}, settings: {}, permissions: "ask" }, [step,
    { ...step, ok: true, at: "steps[1]", value: Array.from({ length: 1000 }, () => "x".repeat(1000)) }])
  assert.equal(answer.ok, false)
  assert.equal(answer.complete, false)
  assert.equal(answer.steps[0]?.code, "denied")
  assert.ok(Buffer.byteLength(JSON.stringify(answer)) < 256 * 1024 - 100)
  assert.equal(answer.steps[1]?.value, undefined)
  assert.ok(answer.omitted.entries > 0)
})

test("exhausted evidence storage retains only the first failure summary and counts later omitted steps", async () => {
  const { journal } = await import("../../src/trial/journal.ts")
  const seen = journal()
  // Fill the ordinary collection, leaving the independently reserved failure-summary space.
  assert.ok(seen.take("x".repeat(10 * 1024 * 1024 - 4096 - 2)))
  const step: TrialStep = { ok: true, at: "steps[0]", questions: [], capabilities: [], state: [], diagnostics: [] }
  seen.retain(step)
  seen.retain({ ...step, ok: false, at: "steps[1]", code: "denied", detail: { reason: "no-answer-in-plan" }, fix: "supply the reviewed trial permission" })
  for (let index = 2; index < 10002; index++) seen.retain({ ...step, at: `steps[${index}]` })
  assert.equal(seen.steps().length, 1)
  assert.equal(seen.steps()[0]?.at, "steps[1]")
  assert.equal(seen.steps()[0]?.code, "denied")
  assert.deepEqual(seen.steps()[0]?.detail, { reason: "no-answer-in-plan" })
  assert.equal(seen.retention().steps, 10001)
  const answer = trialAnswer({ answers: {}, settings: {}, permissions: "ask" }, seen.steps(), [], seen.retention())
  assert.equal(answer.ok, false)
  assert.equal(answer.complete, false)
  assert.equal(answer.omitted.steps, 10001)
  assert.ok(Buffer.byteLength(JSON.stringify(answer.steps)) < 4096)
})

test("plain manifest schemas receive only validated JSON samples", () => {
  assert.deepEqual(sample({ type: "object", properties: {}, additionalProperties: false }), {})
  assert.deepEqual(sample({ type: "array", items: { type: "string" } }), [])
  assert.equal(sample({ type: "number" }), 0)
  assert.equal(sample({ type: "null" }), null)
  assert.equal(sample({ type: "boolean" }), false)
  assert.equal(sample({ type: "string", default: "declared" }), "declared")
  assert.equal(sample({ type: "string", examples: [42, "validated"], default: "default" }), "validated")
  assert.equal(sample({ type: "string", pattern: "^requires-explicit-plan$" }), undefined)
})
