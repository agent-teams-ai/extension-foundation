import type { DrawnFieldPresentation } from "@extension-foundation/core/ui"

/** The renderer owns edit correlation; this adapter only manages DOM input and composition. */
export function typedText(options: {
  readonly element: HTMLInputElement | HTMLTextAreaElement
  readonly change: (value: string) => void
}): { readonly render: (value: string, transition?: DrawnFieldPresentation["editTransition"]) => void; readonly close: () => void } {
  const { element, change } = options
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
    if (!force && value === published) {return}
    published = value
    change(value)
  }
  const input = (event: Event) => {
    if (composing) { compositionChanged = true; return }
    if ("isComposing" in event && event.isComposing === true) {return}
    publish()
  }
  const start = () => {
    composing = true; compositionStart = element.value; compositionChanged = false
    pendingReset = undefined; pendingAck = undefined
  }
  const end = () => {
    composing = false
    if (pendingReset !== undefined) {apply(pendingReset)}
    else if (compositionChanged || element.value !== compositionStart) {publish(true)}
    else if (pendingAck !== undefined) {apply(pendingAck)}
    pendingReset = undefined; pendingAck = undefined
  }
  element.addEventListener("input", input)
  element.addEventListener("compositionstart", start)
  element.addEventListener("compositionend", end)
  return {
    render: (value, transition) => {
      if (closed) {throw new Error("typed text is closed")}
      if (composing) {
        if (transition === "reset") {pendingReset = value}
        else if (transition === "ack") {pendingAck = value}
      } else {apply(value)}
    },
    close: () => {
      if (closed) {return}
      closed = true
      pendingReset = undefined; pendingAck = undefined; compositionStart = ""; published = ""
      element.removeEventListener("input", input)
      element.removeEventListener("compositionstart", start)
      element.removeEventListener("compositionend", end)
    },
  }
}

function applyText(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  if (element.value === value) {return}
  const start = element.selectionStart, end = element.selectionEnd, direction = element.selectionDirection
  element.value = value
  if (start !== null && end !== null) {
    element.setSelectionRange(Math.min(start, value.length), Math.min(end, value.length), direction ?? undefined)
  }
}
