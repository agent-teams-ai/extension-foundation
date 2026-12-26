import { defineOperation, defineState, type Ctx, type MinimalSignal, type Signal } from "../../src/index.ts"
export type Use = [typeof defineOperation, typeof defineState, Ctx<{}>]
export const minimal: [Signal] extends [MinimalSignal] ? [MinimalSignal] extends [Signal] ? true : false : false = true
export const listen = (ctx: Ctx<{}>) => ctx.signal.addEventListener("abort", () => {}, { once: true })

import { outerInputOf, type ManifestAction } from "../../src/run.ts"
export const readOuter = (action: ManifestAction, input: unknown): unknown => outerInputOf(action, input)
