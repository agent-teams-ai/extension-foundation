/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { definePlugin, defineState, defineStep } from "../../../src/features/contract/index.ts"
import type { Load, Step as StepOf } from "../../../src/features/contract/index.ts"
import { inputFor, manifestOf, problemsOf } from "./support.ts"

type Step = Load<{ readonly default: StepOf<number, number> }>
const same = defineStep<number, number>({ up: (old) => old, down: (now) => now, examples: [1] })
const step = (): Step => () => Promise.resolve({ default: same })
const plugin = definePlugin({ id: "a/b", contributes: [] })
const value = Type.Integer()
const named = (names: readonly string[]) => Object.fromEntries(names.map((name) => [name, step()]))

test("a state lists its steps in the order they are written, each with its file", () => {
  const [first, second] = [step(), step()]
  const state = defineState("a/b/count", { value, initial: 0, steps: { "z-first": first, "a-second": second } })
  const files = new Map([[first, "steps/count.z-first.js"], [second, "steps/count.a-second.js"]])
  const manifest = manifestOf(inputFor(plugin, [state], { fileOf: (load) => files.get(load as Step) }))
  assert.deepEqual(manifest.state[0]?.steps, [
    { name: "z-first", file: "steps/count.z-first.js" }, { name: "a-second", file: "steps/count.a-second.js" },
  ])
})

test("a state without steps has no steps key", () => {
  for (const steps of [undefined, {}]) {
    const state = defineState("a/b/count", { value, initial: 0, ...(steps === undefined ? {} : { steps }) })
    const [entry] = manifestOf(inputFor(plugin, [state])).state
    assert.ok(entry !== undefined && !("steps" in entry))
  }
})

test("a step name that begins with a digit, has a capital or is too long is refused", () => {
  for (const name of ["2024-fix", "Fix", "fix_it", "", "a".repeat(64)]) {
    assert.throws(() => defineState("a/b/count", { value, initial: 0, steps: named([name]) }), TypeError, name)
  }
  defineState("a/b/count", { value, initial: 0, steps: named(["a".repeat(63)]) })
})

test("a state has at most 100 steps", () => {
  const names = Array.from({ length: 101 }, (_, index) => `step-${index}`)
  defineState("a/b/count", { value, initial: 0, steps: named(names.slice(1)) })
  assert.throws(() => defineState("a/b/count", { value, initial: 0, steps: named(names) }), TypeError)
})

test("a session state with steps is a problem also when the types were not asked", () => {
  const options = { value, initial: 0, keep: "session", steps: named(["first"]) }
  const state = defineState("a/b/count", options as unknown as { value: typeof value; initial: number })
  assert.deepEqual(problemsOf(inputFor(plugin, [state])).map(({ code, at }) => [code, at]), [["step-not-allowed", "a/b/count"]])
})

test("a step that has no built file is an unknown loader", () => {
  const state = defineState("a/b/count", { value, initial: 0, steps: named(["first"]) })
  assert.deepEqual(problemsOf(inputFor(plugin, [state])).map(({ code }) => code), ["unknown-loader"])
})
