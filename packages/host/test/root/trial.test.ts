import assert from "node:assert/strict"
import test, { after } from "node:test"
import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { runTrial } from "../../src/trial/index.ts"
import { archiveFile, encode, packageBytes } from "../features/packages/support.ts"

const cleanup: (() => Promise<void>)[] = []
after(() => Promise.all(cleanup.map((close) => close())))
const archive = async (code: string, manifest: Partial<Manifest> = {}) => {
  const fixture = await archiveFile(packageBytes({ files: { "logic/run.js": encode(code) }, manifest: {
    contributes: [{ id: "acme/projects/main", action: "handle", target: "acme/projects/read", fields: {}, uses: [], file: "logic/run.js" }],
    opens: { places: [], items: [], events: [], operations: [{ id: "acme/projects/read", exportName: "read", input: {}, output: {}, allow: [], uses: [] }] }, ...manifest,
  } }))
  cleanup.push(fixture.close)
  return fixture.file
}
const capability = { id: "app/projects.read", contract: "contract", input: {}, output: {}, effect: "read" as const }
const needs = [{ id: capability.id, contract: capability.contract }]
const uses = [{ id: capability.id }]
const contribution: ManifestContribution = { id: "acme/projects/main", action: "handle", target: "acme/projects/read", fields: {}, uses, file: "logic/run.js" }
const call = { call: "acme/projects/read", input: {} }

test("the real Host enforces ask and isolated session approval; arrays and code-bearing objects remain values", async () => {
  const file = await archive('export const run = async (_input, ctx) => ctx.projects.read({})', { needs, contributes: [contribution] })
  const denied = await runTrial({ archive: file, capabilities: [capability], plan: { permissions: "ask", steps: [{ ...call, expect: "denied" }] } })
  assert.equal(denied.ok, true, JSON.stringify(denied))
  assert.equal(denied.steps[0]?.code, "denied")
  assert.equal(denied.steps[0]?.capabilities.length, 0)
  assert.equal(denied.steps[0]?.questions[0]?.target, capability.id)
  const approved = await runTrial({ archive: file, capabilities: [capability], plan: { answers: { [capability.id]: { sequence: [{ value: [1, 2] }, { value: { code: "saved" } }] } }, steps: [call, call, call] } })
  assert.equal(approved.ok, true, JSON.stringify(approved))
  assert.deepEqual(approved.steps.map((step) => step.value), [[1, 2], { code: "saved" }, { code: "saved" }])
  assert.equal(approved.permissions, "simulated-session")
  const fresh = await runTrial({ archive: file, capabilities: [capability], plan: { permissions: "ask", steps: [{ ...call, expect: "denied" }] } })
  assert.equal(fresh.steps[0]?.code, "denied", "another disposable Host inherits no grants")
})

test("default schedule ticks run each different interval once through the real background history and state path", async () => {
  const schedules = ["1m", "1h"].map((every, index): ManifestContribution => ({ id: `acme/projects/s${index}`, action: "add", target: "host/schedule", fields: { every }, uses: [], file: "logic/run.js" }))
  const file = await archive('export const run = async (ctx) => { await ctx.state({ id: "acme/projects/count" }).update(n => n + 1) }', {
    contributes: schedules, opens: { places: [], items: [], events: [], operations: [] },
    state: [{ id: "acme/projects/count", value: { type: "number" }, initial: 0, keep: "session", for: "everyone", allow: [] }],
  })
  const result = await runTrial({ archive: file })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(result.steps.length, 1)
  assert.deepEqual(result.steps[0]?.state.map(({ value }) => value), [1, 2])
  const timed = await runTrial({ archive: file, plan: { steps: [{ after: "1h" }] } })
  assert.equal(timed.ok, true, JSON.stringify(timed))
  // B2 schedule contract: missed runs are not caught up. Native Host work
  // can settle at the end of this collapsed virtual-time jump.
  assert.equal(timed.steps[0]?.state.length, 2, JSON.stringify(timed))
})

test("explicit natural advances wait for actual scheduled work without an extra timer", async () => {
  const schedules = ["1m", "1h"].map((every, index): ManifestContribution => ({ id: `acme/projects/s${index}`, action: "add", target: "host/schedule", fields: { every }, uses: [], file: "logic/run.js" }))
  // The fixture's read operation confirms completed writes, without another clock.
  const file = await archive(`let completed = 0
let waiting = []
export const run = async (input, ctx) => {
  if (ctx) {
    if (completed < input.expected) await new Promise(resolve => waiting.push({ expected: input.expected, resolve }))
    return ctx.state({ id: "acme/projects/count" }).read()
  }
  await input.state({ id: "acme/projects/count" }).update(n => n + 1)
  completed++
  for (const entry of waiting) if (entry.expected <= completed) entry.resolve()
  waiting = waiting.filter(entry => entry.expected > completed)
}`, {
    contributes: [...schedules, { id: "acme/projects/barrier", action: "handle", target: "acme/projects/read", fields: {}, uses: [], file: "logic/run.js" }],
    opens: { places: [], items: [], events: [], operations: [{ id: "acme/projects/read", exportName: "read", input: { type: "object", properties: { expected: { type: "integer", minimum: 0 } }, required: ["expected"], additionalProperties: false }, output: { type: "number" }, allow: [], uses: [] }] },
    state: [{ id: "acme/projects/count", value: { type: "number" }, initial: 0, keep: "session", for: "everyone", allow: [] }],
  })
  const steps = Array.from({ length: 60 }, (_, index) => [
    { after: "1m" }, { call: "acme/projects/read", input: { expected: index === 59 ? 61 : index + 1 } },
  ]).flat()
  const result = await runTrial({ archive: file, plan: { steps } })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(result.steps.at(-1)?.value, 61)
})

test("an invalid plan refuses before loading a plugin or recording a trial effect", async () => {
  const result = await runTrial({ archive: "/missing/no-plugin.tgz", plan: { answers: { unknown: { sequence: [] } } } })
  assert.equal(result.problems[0]?.code, "plan-invalid")
  assert.deepEqual(result.steps, [])
})

test("HTTP has a successful plan control and a precise refusal with no network fallback", async () => {
  const { describeCapability, http } = await import("@extension-foundation/core")
  const { sha256 } = await import("../features/packages/support.ts")
  const info = describeCapability(http.request, sha256)
  const file = await archive('export const run = async (_input, ctx) => ctx.http.request({ url: "https://example.test/path" })', {
    needs: [{ id: info.id, contract: info.contract }],
    contributes: [{ ...contribution, uses: [{ id: info.id, only: { to: ["https://example.test"] } }] }],
  })
  const refused = await runTrial({ archive: file, plan: { steps: [{ ...call, expect: "denied" }] } })
  assert.equal(refused.ok, true, JSON.stringify(refused))
  assert.equal(refused.steps[0]?.code, "denied")
  assert.deepEqual(refused.steps[0]?.detail, { reason: "no-answer-in-plan" })
  const supplied = { status: 200, headers: {}, body: "only-from-the-plan" }
  const passed = await runTrial({ archive: file, plan: { answers: { [info.id]: { value: supplied } }, steps: [call] } })
  assert.equal(passed.ok, true, JSON.stringify(passed))
  assert.deepEqual(passed.steps[0]?.value, supplied)
  assert.equal(passed.steps[0]?.capabilities[0]?.answered, "plan")
})

test("trial platform capabilities use the canonical definition and reject a supplied contract drift", async () => {
  const { describeCapability, notify } = await import("@extension-foundation/core")
  const { sha256 } = await import("../features/packages/support.ts")
  const canonical = describeCapability(notify, sha256)
  const file = await archive("export const run = () => null")
  const accepted = await runTrial({ archive: file, capabilities: [canonical], plan: { steps: [] } })
  assert.equal(accepted.ok, true, JSON.stringify(accepted))
  await assert.rejects(runTrial({ archive: file, capabilities: [{ ...canonical, contract: `${canonical.contract}0` }], plan: { steps: [] } }),
    (error: unknown) => error instanceof TypeError && error.message.includes("must have the contract of the platform definition"))
})

test("explicit state facets delegate set, update and read to the installed Host owner", async () => {
  const file = await archive('export const run = async (_input, ctx) => { const cell = ctx.state({ id: "acme/projects/count" }); await cell.set(4); await cell.update(n => n + 3); return cell.read() }', {
    state: [{ id: "acme/projects/count", value: { type: "number" }, initial: 0, keep: "session", for: "everyone", allow: [] }],
  })
  const result = await runTrial({ archive: file, plan: { steps: [call] } })
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(result.steps[0]?.value, 7)
  assert.deepEqual(result.steps[0]?.state.map(({ value }) => value), [4, 7])
})
