/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { readManifest } from "../../../src/features/manifest/index.ts"

const digest = `sha256:${"0".repeat(64)}`
const file = (path: string, purpose = "logic") => ({ path, digest, size: 1, purpose })
const step = (name: string, over: Record<string, unknown> = {}) => ({ name, file: "steps/s.one.js", ...over })

const read = (steps: readonly unknown[], over: Record<string, unknown> = {}, files = [file("steps/s.one.js")]) => {
  const state = { id: "a/p/s", value: {}, initial: 0, keep: "always", for: "person", allow: [], steps, ...over }
  const manifest = {
    format: 1, id: "a/p", version: "1.0.0", title: "P", builtWith: "0.2.0", contributes: [], needs: [],
    opens: { places: [], items: [], operations: [], events: [] }, requires: [], state: [state], settings: [],
    environment: [], files,
  }
  return readManifest(new TextEncoder().encode(JSON.stringify(manifest)))
}

const refused = (result: ReturnType<typeof read>, code: string, at: string): void => {
  assert.ok(!result.ok, "the manifest was read")
  assert.deepEqual(result.problems.map((problem) => [problem.code, problem.at]), [[code, at]])
  assert.ok(result.problems[0]?.fix)
}

test("a state with steps is read", () => {
  const result = read([step("one"), step("two")])
  assert.ok(result.ok, JSON.stringify(result))
  assert.deepEqual(result.manifest.state[0]?.steps?.map(({ name }) => name), ["one", "two"])
  assert.deepEqual(result.ignored, [])
})

test("a one-way step is read", () => {
  const result = read([step("one", { oneWay: true })])
  assert.ok(result.ok, JSON.stringify(result))
  assert.equal(result.manifest.state[0]?.steps?.[0]?.oneWay, true)
})

test("oneWay is only true", () => {
  const result = read([step("one", { oneWay: false })])
  assert.ok(!result.ok && result.problems.some(({ code }) => code === "bad-shape"), JSON.stringify(result))
})

test("a repeated step name is refused", () => refused(read([step("one"), step("one")]), "duplicate-id", "/state/0/steps/1/name"))

test("a step name of another form is refused", () => refused(read([step("2024-fix")]), "bad-shape", "/state/0/steps/0/name"))

test("a step file that is not in files is refused", () =>
  refused(read([step("one", { file: "steps/s.gone.js" })]), "unknown-file", "/state/0/steps/0/file"))

test("a step file of another purpose is refused", () =>
  refused(read([step("one")], {}, [file("steps/s.one.js", "view")]), "unknown-file", "/state/0/steps/0/file"))

test("an unknown key in a step refuses the plugin", () => {
  const result = read([step("one", { when: "later" })])
  assert.ok(!result.ok && result.problems.some(({ code }) => code === "bad-shape"), JSON.stringify(result))
})

test("a session state has no steps", () => refused(read([step("one")], { keep: "session" }), "bad-shape", "/state/0/steps"))

test("a state has at most 100 steps", () => {
  const steps = Array.from({ length: 101 }, (_, index) => step(`s-${index}`))
  assert.ok(read(steps.slice(1)).ok)
  refused(read(steps), "limit-exceeded", "/state/0/steps")
})
