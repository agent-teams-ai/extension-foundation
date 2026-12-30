import { createTypedEdit, type DrawnComponent, type EditReceipt } from "@extension-foundation/core/ui"
import { target, type Report } from "./inspect.ts"

function active(document: Document): Element | null {
  let element = document.activeElement
  while (element?.shadowRoot?.activeElement) {element = element.shadowRoot.activeElement}
  return element
}

export async function keyboard(options: {
  readonly component: DrawnComponent; readonly kind: string; readonly before: HTMLButtonElement
  readonly press: (key: string) => Promise<void>; readonly calls: () => number; readonly report: Report
}): Promise<void> {
  const { component, kind, before, press, calls, report } = options
  if (!["action", "field", "tabs", "table"].includes(kind)) {return}
  const control = target(component.element, kind)
  if (control === null) { report("keyboard", "No keyboard control was found"); return }
  before.focus()
  await press("Tab")
  if (active(before.ownerDocument) !== control) { report("keyboard", "The control is not reachable with Tab"); return }
  const previous = calls()
  await press(kind === "tabs" ? "ArrowRight" : kind === "field" ? "a" : "Enter")
  if (calls() === previous) {report("keyboard", "The keyboard action did not invoke its callback")}
}

/** The SDK remains the only edit-order authority during the delayed-field probe. */
export async function lateField(component: DrawnComponent, press: (key: string) => Promise<void>, report: Report): Promise<void> {
  const authority = createTypedEdit("")
  const receipts: EditReceipt[] = []
  const onChange = (value: string) => { receipts.push(authority.change(value)) }
  const show = (value: string, intent?: Parameters<typeof authority.render>[1]) => {
    const result = authority.render(value, intent)
    component.show({ type: "text", label: "Delayed field", value: result.value, editTransition: result.transition, onChange })
  }
  try {
    show("")
    const input = target(component.element, "field")
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) { report("late-answer", "Text input is unavailable"); return }
    input.focus()
    await press("a"); await press("b")
    if (receipts.length < 2) { report("late-answer", "The field did not publish two edits"); return }
    const value = input.value
    show("old correction", { kind: "ack", receipt: receipts.at(0)! })
    if (input.value !== value) {report("late-answer", "An earlier answer erased a newer edit")}
    const reset = authority.reset()
    show("reset", { kind: "reset", reset })
    if (input.value !== "reset") {report("reset", "A fresh explicit reset was not applied")}
  } finally { authority.close() }
}
