import type { Theme, ThemeSource } from "../../../src/features/ui/index.ts"
const theme: Theme = { dark: true, direction: "rtl", language: "ar", reducedMotion: true }
const source: ThemeSource = { read: () => theme, watch: () => () => {} }
// @ts-expect-error CSS roles do not belong in the portable non-CSS theme contract
const css: Theme = { ...theme, color: "red" }
// @ts-expect-error Theme values are immutable
source.read().dark = false
void css

import { Type } from "typebox"
import { defineComponent } from "../../../src/features/ui/index.ts"
import type { ViewEntry } from "../../../src/features/contract/index.ts"
const chart = defineComponent("acme/chart", Type.Object({ title: Type.String() }))
const view: ViewEntry<{}> = { load: async () => ({ default: () => null }), components: [chart] }
// @ts-expect-error author metadata lists component definitions rather than wire names
const wireNames: ViewEntry<{}> = { load: async () => ({ default: () => null }), components: ["acme/chart"] }
void [view, wireNames]
