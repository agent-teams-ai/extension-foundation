import type { EditIntent, EditReceipt, TypedEdit } from "@extension-foundation/core/ui"

/** A field borrows the mount's edit authority; close only detaches its DOM listeners. */
export function typedText(options: {
  readonly element: HTMLInputElement | HTMLTextAreaElement
  readonly edit: TypedEdit
  readonly change: (value: string, receipt: EditReceipt) => void
}): { readonly render: (value: string, intent?: EditIntent) => void; readonly close: () => void } {
  const { element, edit, change } = options
  let closed = false
  let composing = false
  let pendingReset: string | undefined
  let pendingAck: string | undefined
  let compositionStart = ""
  let compositionChanged = false
  let published = element.value
  const apply = (value: string) => {
    published = value
    applyText(element, value)
  }
  const publish = (force = false) => {
    const value = element.value
    if (!force && value === published) return
    published = value
    change(value, edit.change(value))
  }
  const input = (event: Event) => {
    if (composing) { compositionChanged = true; return }
    if ("isComposing" in event && event.isComposing === true) return
    publish()
  }
  const start = () => {
    composing = true; compositionStart = element.value; compositionChanged = false
    pendingReset = undefined; pendingAck = undefined
  }
  const end = () => {
    composing = false
    if (pendingReset !== undefined) apply(pendingReset)
    else if (compositionChanged || element.value !== compositionStart) publish(true)
    else if (pendingAck !== undefined) apply(pendingAck)
    pendingReset = undefined; pendingAck = undefined
  }
  element.addEventListener("input", input)
  element.addEventListener("compositionstart", start)
  element.addEventListener("compositionend", end)
  return {
    render: (value, intent) => {
      if (closed) throw new Error("typed text is closed")
      const result = edit.render(value, intent)
      if (composing) {
        if (result.transition === "reset") pendingReset = result.value
        else if (result.transition === "ack") pendingAck = result.value
      } else apply(result.value)
    },
    close: () => {
      if (closed) return
      closed = true
      pendingReset = undefined; pendingAck = undefined; compositionStart = ""; published = ""
      element.removeEventListener("input", input)
      element.removeEventListener("compositionstart", start)
      element.removeEventListener("compositionend", end)
    },
  }
}

function applyText(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  if (element.value === value) return
  const start = element.selectionStart, end = element.selectionEnd, direction = element.selectionDirection
  element.value = value
  if (start !== null && end !== null) {
    element.setSelectionRange(Math.min(start, value.length), Math.min(end, value.length), direction ?? undefined)
  }
}
