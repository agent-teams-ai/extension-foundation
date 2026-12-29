import type { DrawnComponent } from "@extension-foundation/core/ui"

export interface Problem { readonly kind: string; readonly check: string; readonly problem: string }
export type Report = (check: string, problem: string) => void

export function target(element: HTMLElement, kind: string): HTMLElement | null {
  const selector = kind === "field" ? "input,textarea,select" : kind === "tabs" ? '[role="tab"]' :
    kind === "table" ? "tbody button,[role=row] button" : "button"
  return element.matches(selector) ? element : element.querySelector<HTMLElement>(selector)
}
function visible(element: HTMLElement): boolean {
  const style = getComputedStyle(element)
  return !element.hidden && style.display !== "none" && style.visibility !== "hidden" && element.getClientRects().length > 0
}
function named(element: HTMLElement): boolean {
  if (element.getAttribute("aria-hidden") === "true") return false
  const direct = element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? element.getAttribute("title")
  if (direct?.trim()) return true
  const ids = element.getAttribute("aria-labelledby")?.trim().split(/\s+/u) ?? []
  if (ids.some(id => element.ownerDocument.getElementById(id)?.textContent?.trim())) return true
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
    return [...element.labels ?? []].some(label => label.textContent?.trim())
  }
  return Boolean(element.textContent?.trim())
}
export function basic(component: DrawnComponent, kind: string, report: Report): void {
  const element = component.element
  if (!element.isConnected || !visible(element)) report("draw", "Component did not draw a visible element")
  const subject = ["action", "field", "tabs", "table"].includes(kind) ? target(element, kind) : element
  if (subject === null || !named(subject)) report("name", "The component has no accessible name")
  if (kind === "table") {
    const grid = element.matches("table,[role=table],[role=grid]") ? element : element.querySelector<HTMLElement>("table,[role=table],[role=grid]")
    const caption = grid?.querySelector("caption")?.textContent?.trim()
    const label = grid?.getAttribute("aria-label")?.trim()
    const ids = grid?.getAttribute("aria-labelledby")?.trim().split(/\s+/u) ?? []
    const referenced = ids.some(id => grid?.ownerDocument.getElementById(id)?.textContent?.trim())
    if (grid === null || grid === undefined || (!caption && !label && !referenced)) report("name", "The table itself has no accessible name")
  }
  if (kind === "image" && !(element.matches("img[src]") || element.querySelector("img[src]") !== null)) {
    report("not-supported", "Image source display could not be verified")
  }
  if (element.scrollWidth > element.clientWidth + 1) report("overflow", "Long right-to-left content extends beyond the element")
}
export function visibleText(element: HTMLElement, text: string): boolean {
  return [element, ...element.querySelectorAll<HTMLElement>("*")].some(node => visible(node) &&
    [...node.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.textContent?.includes(text)))
}
export function exposed(element: HTMLElement, selector: string): boolean {
  return element.matches(selector) || element.querySelector(selector) !== null
}
