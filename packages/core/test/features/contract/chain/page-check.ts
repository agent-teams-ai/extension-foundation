import type { PageElement, PageRoot, Ui } from "../../../../src/features/contract/index.ts"
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
export const element: Same<PageElement, HTMLElement> = true
export const root: Same<PageRoot, ShadowRoot | Document> = true
export const view = { mount(element: PageElement, _ctx: {}) { element.textContent = "x" } }
export const text = (ui: Ui) => ui.overlay.textContent
import type { Ctx, Signal } from "../../../../src/features/contract/index.ts"
export const signal: Same<Signal, AbortSignal> = true
export const pass = (ctx: Ctx<{}>) => fetch("https://example.test", { signal: ctx.signal })
