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
  return element.hidden === false && style.display !== "none" && style.visibility !== "hidden" && element.getClientRects().length > 0
}
const hasText = (value: string | null | undefined): boolean => value !== null && value !== undefined && value.trim() !== ""
function named(element: HTMLElement): boolean {
  if (element.getAttribute("aria-hidden") === "true") {return false}
  const direct = element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? element.getAttribute("title")
  if (hasText(direct)) {return true}
  const ids = element.getAttribute("aria-labelledby")?.trim().split(/\s+/u) ?? []
  if (ids.some(id => hasText(element.ownerDocument.getElementById(id)?.textContent))) {return true}
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
    return [...element.labels ?? []].some(label => hasText(label.textContent))
  }
  return hasText(element.textContent)
}
function tableNamed(element: HTMLElement): boolean {
  const grid = element.matches("table,[role=table],[role=grid]") ? element : element.querySelector<HTMLElement>("table,[role=table],[role=grid]")
  if (grid === null) {return false}
  const caption = grid.querySelector("caption")?.textContent
  const label = grid.getAttribute("aria-label")
  const ids = grid.getAttribute("aria-labelledby")?.trim().split(/\s+/u) ?? []
  return hasText(caption) || hasText(label) || ids.some(id => hasText(grid.ownerDocument.getElementById(id)?.textContent))
}
export function basic(component: DrawnComponent, kind: string, report: Report): void {
  const element = component.element
  if (!element.isConnected || !visible(element)) {report("draw", "Component did not draw a visible element")}
  const subject = ["action", "field", "tabs", "table"].includes(kind) ? target(element, kind) : element
  if (subject === null || !named(subject)) {report("name", "The component has no accessible name")}
  if (kind === "table") {
    if (!tableNamed(element)) {report("name", "The table itself has no accessible name")}
  }
  if (kind === "image" && !(element.matches("img[src]") || element.querySelector("img[src]") !== null)) {
    report("not-supported", "Image source display could not be verified")
  }
  if (element.scrollWidth > element.clientWidth + 1) {report("overflow", "Long right-to-left content extends beyond the element")}
}
export function visibleText(element: HTMLElement, text: string): boolean {
  return [element, ...element.querySelectorAll<HTMLElement>("*")].some(node => visible(node) &&
    [...node.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.textContent?.includes(text) === true))
}
export function exposed(element: HTMLElement, selector: string): boolean {
  return element.matches(selector) || element.querySelector(selector) !== null
}
