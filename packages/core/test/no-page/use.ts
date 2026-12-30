import { defineOperation, defineState, type Ctx, type MinimalSignal, type Signal } from "../../src/index.ts"
export type Use = [typeof defineOperation, typeof defineState, Ctx<{}>]
export const minimal: [Signal] extends [MinimalSignal] ? [MinimalSignal] extends [Signal] ? true : false : false = true
export const listen = (ctx: Ctx<{}>) => ctx.signal.addEventListener("abort", () => {}, { once: true })

import { outerInputOf, type ManifestAction } from "../../src/run.ts"
export const readOuter = (action: ManifestAction, input: unknown): unknown => outerInputOf(action, input)

import type { SettingsContract as RootSettings } from "../../src/index.ts"
import type { SettingsContract as RunSettings } from "../../src/run.ts"
import type { SettingsContract as UiSettings } from "../../src/ui.ts"
import type { SettingsContract as ReactSettings } from "../../src/ui-react.ts"
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
export const settingsEntriesMatch: [Same<RootSettings<{ title: string }>, RunSettings<{ title: string }>>,
  Same<RootSettings<{ title: string }>, UiSettings<{ title: string }>>,
  Same<RootSettings<{ title: string }>, ReactSettings<{ title: string }>>] = [true, true, true]
