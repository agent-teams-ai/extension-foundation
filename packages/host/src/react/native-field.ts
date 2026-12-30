import { createElement, useCallback, useLayoutEffect, type ComponentType, type ReactNode } from "react"
import type { DrawnComponent, DrawnFieldPresentation, ImmediateFieldProps } from "@extension-foundation/core/ui"
import { typedText } from "../client/typed-text.ts"
import type { createDrawnComponents } from "./drawn-components.ts"

type TextField = Extract<ImmediateFieldProps, { readonly type: "text" | "long-text" }> & DrawnFieldPresentation
/**
 * A trusted presenter binds one uncontrolled native text input or textarea.
 * W2 owns its value and input/composition listeners; the presenter supplies neither.
 */
export type NativeFieldProps = Omit<Extract<ImmediateFieldProps, { readonly type: "text" | "long-text" }>, "value" | "onChange" | "mode"> & {
  readonly bindInput: (element: HTMLInputElement | HTMLTextAreaElement | null) => void
}
type Presentation = Omit<NativeFieldProps, "bindInput"> & { readonly epoch: number; readonly children?: ReactNode }

function isTextField(value: object): value is TextField {
  return "type" in value && (value.type === "text" || value.type === "long-text")
    && "label" in value && typeof value.label === "string" && "value" in value && typeof value.value === "string"
    && (("readOnly" in value && value.readOnly === true) || ("onChange" in value && typeof value.onChange === "function"))
    && (!("editTransition" in value) || value.editTransition === "ack" || value.editTransition === "reset" || value.editTransition === "unchanged")
}

/** The W2 controller alone owns native text and composition; the presenter only binds its element. */
export function nativeField(store: ReturnType<typeof createDrawnComponents>, Presenter: ComponentType<NativeFieldProps>,
  failed: (error: unknown) => void): DrawnComponent {
  let active = false, invalid = false, attached = false, epoch = 0, detach = 0
  let current: TextField | undefined
  let element: HTMLInputElement | HTMLTextAreaElement | undefined
  let text: ReturnType<typeof typedText> | undefined
  let base: DrawnComponent
  const fail = (): void => { if (active && !invalid) { invalid = true; failed(new Error("native field binding unavailable")) } }
  const clear = (): void => { text?.close(); text = undefined; if (element !== undefined) {element.value = "";} element = undefined }
  const bind = (node: HTMLInputElement | HTMLTextAreaElement | null, owner: number): void => {
    if (!active || owner !== epoch || invalid) {return}
    if (node === null) {
      attached = false
      const ticket = ++detach
      queueMicrotask(() => { if (active && owner === epoch && !attached && ticket === detach) { clear(); fail() } })
      return
    }
    const window = base.element.ownerDocument.defaultView
    const valid = current?.type === "text" ? window !== null && node instanceof window.HTMLInputElement && node.type === "text"
      : current?.type === "long-text" && window !== null && node instanceof window.HTMLTextAreaElement
    if (!valid || node.ownerDocument !== base.element.ownerDocument || !base.element.contains(node) || (element !== undefined && element !== node)) { fail(); return }
    attached = true; detach++
    if (element !== undefined) {return}
    element = node
    text = typedText({ element: node, change: value => {
      const field = current
      if (active && field !== undefined && field.readOnly !== true && field.disabled !== true) {field.onChange(value)}
    } })
    if (current !== undefined) {text.render(current.value, current.editTransition)}
  }
  const NativePortal = ({ epoch: owner, children: _children, ...props }: Presentation): ReactNode => {
    const bindInput = useCallback((node: HTMLInputElement | HTMLTextAreaElement | null) => { bind(node, owner) }, [owner])
    useLayoutEffect(() => { if (active && owner === epoch && !attached) {fail()} }, [owner])
    return createElement(Presenter, { ...props, bindInput })
  }
  base = store.make(NativePortal, failed)
  return {
    element: base.element, content: base.content,
    show: value => {
      if (!active) { active = true; invalid = false; epoch++ }
      if (!isTextField(value) || (current !== undefined && current.type !== value.type)) { fail(); return }
      current = value
      text?.render(value.value, value.editTransition)
      base.show({ type: value.type, label: value.label, hint: value.hint, error: value.error, placeholder: value.placeholder,
        disabled: value.disabled, readOnly: value.readOnly, size: value.size, epoch })
    },
    close: () => {
      if (!active) {return}
      active = false; epoch++; detach++; attached = false; current = undefined
      clear(); base.close()
    },
  }
}
