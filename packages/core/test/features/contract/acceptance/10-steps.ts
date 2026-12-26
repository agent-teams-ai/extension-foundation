import { Type } from "typebox"
import { defineState, defineStep } from "../../../../src/features/contract/index.ts"
import type { Ctx } from "../../../../src/features/contract/index.ts"

const value = Type.Integer()
const load = <S>(step: S) => () => Promise.resolve({ default: step })
const step = load(defineStep<number, string>({ up: (old) => String(old), down: (now) => Number(now), examples: [1] }))
const later = load(defineStep<number, number>({ up: async (old, { key }) => key === null ? old : -old, down: "not-possible", examples: [1] }))

defineState("a/b/count", { value, initial: 0, steps: { first: step, second: later } })
defineState("a/b/kept", { value, initial: 0, keep: "always", steps: { first: step } })
defineState("a/b/keyed", { value, initial: 0, key: Type.String(), steps: { first: step } })
defineState("a/b/session", { value, initial: 0, keep: "session" })

// @ts-expect-error a state of one session has no steps
defineState("a/b/gone", { value, initial: 0, keep: "session", steps: { first: step } })
// @ts-expect-error a step says how to go back
defineStep<number, number>({ up: (old) => old, examples: [1] })
// @ts-expect-error a step has examples
defineStep<number, number>({ up: (old) => old, down: "not-possible" })
// @ts-expect-error at least one example
defineStep<number, number>({ up: (old) => old, down: "not-possible", examples: [] })
// @ts-expect-error `down` is a function or "not-possible"
defineStep<number, number>({ up: (old) => old, down: "never", examples: [1] })
// @ts-expect-error a step gets no ctx
defineStep<number, number>({ up: (old: number, _ctx: Ctx<object>) => old, down: "not-possible", examples: [1] })
