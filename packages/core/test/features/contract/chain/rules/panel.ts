import type { Ctx } from "../../../../../src/features/contract/index.ts"
import type { entryPanels } from "../history/contract.ts"
export function mount(element: HTMLElement, ctx: Ctx<{ place: typeof entryPanels }>) { element.textContent = `Risk of ${ctx.input.entryId}` }
