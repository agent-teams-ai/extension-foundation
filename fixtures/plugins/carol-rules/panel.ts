// panel.ts: the plan shows no code for this view; a `mount` view, as in the chain example of `core`.
import type { Ctx } from "@extension-foundation/core";
import type { entryPanels } from "@bob/history-contract";

export function mount(element: HTMLElement, ctx: Ctx<{ place: typeof entryPanels }>) {
  element.textContent = `Risk of ${ctx.input.entryId}`;
}
