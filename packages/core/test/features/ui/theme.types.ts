import type { Theme, ThemeSource } from "../../../src/features/ui/index.ts"
const theme: Theme = { dark: true, direction: "rtl", language: "ar", reducedMotion: true }
const source: ThemeSource = { read: () => theme, watch: () => () => {} }
// @ts-expect-error CSS roles do not belong in the portable non-CSS theme contract
const css: Theme = { ...theme, color: "red" }
// @ts-expect-error Theme values are immutable
source.read().dark = false
void css
