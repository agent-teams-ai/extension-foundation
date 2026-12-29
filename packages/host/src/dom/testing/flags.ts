import type { DrawnComponent } from "@extension-foundation/core/ui"
import { exposed, target, visibleText, type Report } from "./inspect.ts"

function signature(element: HTMLElement | null): string {
  if (element === null) return ""
  const style = getComputedStyle(element)
  return [style.color, style.backgroundColor, style.borderColor, style.opacity, style.textDecorationLine].join("|")
}
function busy(component: DrawnComponent, kind: "action" | "form", report: Report): void {
  const callback = () => {}
  const base = kind === "action" ? { label: "Action", onPress: callback } : { submitLabel: "Submit", onSubmit: callback }
  component.show(base)
  const before = component.element.textContent
  component.show({ ...base, busy: true })
  if (!exposed(component.element, '[aria-busy="true"]')) report("not-supported", "busy is not exposed")
  if (component.element.textContent === before && !exposed(component.element, 'progress,[role="progressbar"],[role="status"]')) {
    report("not-supported", "busy has no visible indicator")
  }
}
function disabledAction(component: DrawnComponent, report: Report): void {
  const base = { label: "Action", onPress: () => {} }
  component.show(base)
  const before = signature(target(component.element, "action"))
  component.show({ ...base, disabled: true })
  const button = target(component.element, "action")
  if (button === null || !(button.matches(":disabled") || button.getAttribute("aria-disabled") === "true")) {
    report("not-supported", "disabled is not exposed")
  }
  if (signature(button) === before) report("not-supported", "disabled has no visible indicator")
}
function fieldFlags(component: DrawnComponent, report: Report): void {
  const onChange = () => {}
  const base = { type: "text", label: "Field", value: "value", onChange }
  component.show(base)
  const before = signature(target(component.element, "field"))
  const beforeText = component.element.textContent
  component.show({ ...base, disabled: true })
  const disabled = target(component.element, "field")
  if (disabled === null || !(disabled.matches(":disabled") || disabled.getAttribute("aria-disabled") === "true")) {
    report("not-supported", "disabled is not exposed")
  }
  if (signature(disabled) === before) report("not-supported", "disabled has no visible indicator")
  component.show({ type: "text", label: "Field", value: "value", readOnly: true })
  const readonly = target(component.element, "field")
  if (readonly === null || !(readonly.matches("[readonly]") || readonly.getAttribute("aria-readonly") === "true")) {
    report("not-supported", "readOnly is not exposed")
  }
  if (signature(readonly) === before && component.element.textContent === beforeText) report("not-supported", "readOnly has no visible indicator")
  component.show({ ...base, error: "Error proof" })
  if (!exposed(component.element, '[aria-invalid="true"],[role="alert"]')) report("not-supported", "error is not exposed")
  if (!visibleText(component.element, "Error proof")) report("not-supported", "error is not visible as text")
}
export function flags(component: DrawnComponent, kind: string, report: Report): void {
  if (kind === "action" || kind === "form") busy(component, kind, report)
  if (kind === "action") disabledAction(component, report)
  if (kind === "field") fieldFlags(component, report)
  if (kind === "form") {
    component.show({ submitLabel: "Submit", onSubmit: () => {}, error: "Error proof" })
    if (!exposed(component.element, '[role="alert"],[aria-invalid="true"]')) report("not-supported", "error is not exposed")
    if (!visibleText(component.element, "Error proof")) report("not-supported", "error is not visible as text")
  }
}
