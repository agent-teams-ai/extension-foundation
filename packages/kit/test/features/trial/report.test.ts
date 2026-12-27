import assert from "node:assert/strict"
import test from "node:test"
import { tryPlugin } from "../../../src/features/trial/index.ts"
import { readTrialReport } from "../../../src/features/trial/report.ts"

const answer = { ok: true, complete: true, problems: [], warnings: [], steps: [], omitted: { steps: 0, entries: 0 }, profile: "trusted-local-project", permissions: "ask" }
test("an untrusted project is refused before reading even its manifest", async () => {
  const result = await tryPlugin({ folder: "/unavailable/project" })
  assert.deepEqual(result.problems.map(({ code }) => code), ["project-trust-required"])
})
test("a child result requires one closed complete frame and cannot turn a failed step into success", () => {
  assert.equal(readTrialReport(`frame:${JSON.stringify(answer)}\n`, "frame:")?.ok, true)
  for (const text of [`frame:${JSON.stringify(answer)}\nframe:${JSON.stringify(answer)}`, `noise\nframe:${JSON.stringify(answer)}`, 'frame:{"ok":true}', `frame:${JSON.stringify({ ...answer, unexpected: true })}`]) {
    assert.equal(readTrialReport(text, "frame:"), undefined)
  }
  const failed = { ok: false, at: "steps[0]", code: "denied", questions: [], capabilities: [], state: [], diagnostics: [] }
  assert.equal(readTrialReport(`frame:${JSON.stringify({ ...answer, steps: [failed] })}`, "frame:"), undefined)
})

test("a claimed success needs object steps with an explicit true status", () => {
  const step = { ok: true, at: "steps[0]", questions: [], capabilities: [], state: [], diagnostics: [] }
  assert.equal(readTrialReport(`frame:${JSON.stringify({ ...answer, steps: [step] })}`, "frame:")?.ok, true)
  for (const entry of [null, false, 1, "done", {}, { ...step, ok: false }]) {
    assert.equal(readTrialReport(`frame:${JSON.stringify({ ...answer, steps: [entry] })}`, "frame:"), undefined)
  }
})
