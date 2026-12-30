import type { DrawnComponent, Kind } from "@extension-foundation/core/ui"
import { target, type Report } from "./inspect.ts"

const marker = "Reopened component"
function presentation(kind: Kind, props: object, after: boolean): object {
  const value = after ? marker : "Before close"
  switch (kind) {
    case "stack": case "row": return { ...props, background: after ? "#e0d0c0" : "#102030" }
    case "text": return { ...props, color: after ? "#e0d0c0" : "#102030" }
    case "action": return { ...props, label: value }
    case "field": return { ...props, value }
    case "list": case "image": case "status": return { ...props, label: value }
    case "section": case "card": return { ...props, title: value }
    case "form": return { ...props, submitLabel: value }
    case "tabs": return { ...props, items: [{ id: "one", label: value }, { id: "two", label: "Two" }], value: "one" }
    case "table": return { ...props, label: value }
  }
}
function observation(component: DrawnComponent, kind: Kind): string {
  const element = component.element
  if (kind === "stack" || kind === "row") {return getComputedStyle(element).backgroundColor}
  if (kind === "text") {return getComputedStyle(element).color}
  if (kind === "field") {
    const input = target(element, kind)
    return input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement ? input.value : ""
  }
  const labels = [element, ...element.querySelectorAll<HTMLElement>("[aria-label],[alt]")]
    .map(item => item.getAttribute("aria-label") ?? item.getAttribute("alt") ?? "").join(" ")
  return `${labels} ${element.textContent}`
}
/** A connected element alone does not establish that a closed component can show again. */
export function reopen(component: DrawnComponent, kind: Kind, props: object, report: Report): void {
  component.show(presentation(kind, props, false))
  const before = observation(component, kind)
  component.close()
  component.show(presentation(kind, props, true))
  const after = observation(component, kind)
  if (kind === "stack" || kind === "row" || kind === "text") {
    if (after === before) {report("not-supported", "Reopening could not be observed through the presentation change")}
  } else if (!after.includes(marker)) {report("reopen", "show after close did not apply the new value")}
}
