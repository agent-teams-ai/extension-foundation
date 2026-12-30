import { CallError } from "@extension-foundation/core/run"
import type { DrawnComponent, DrawnFieldPresentation, ImmediateFieldProps, ThemeSource } from "@extension-foundation/core/ui"
import { typedText } from "../../client/typed-text.ts"
import { withTheme } from "./layout.ts"

type Presentation = ImmediateFieldProps & DrawnFieldPresentation
type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
interface FieldState {
  readonly element: HTMLDivElement; readonly label: HTMLLabelElement; readonly title: HTMLSpanElement
  readonly hint: HTMLParagraphElement; readonly error: HTMLParagraphElement; readonly readonlyNotice: HTMLSpanElement
  control: Control | undefined; kind: Presentation["type"] | undefined; current: Presentation | undefined
  text: ReturnType<typeof typedText> | undefined
  listening: boolean; incomplete: boolean; changed: () => void; blur: () => void
}
let sequence = 0

/** A type change is incompatible with a mounted native control and must remount. */
export function field(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("div"), label = document.createElement("label"), title = document.createElement("span")
  const hint = document.createElement("p"), error = document.createElement("p"), readonlyNotice = document.createElement("span")
  readonlyNotice.setAttribute("aria-hidden", "true")
  element.className = "plugin-look plugin-look-field"
  const id = `plugin-look-field-${++sequence}`
  hint.id = `${id}-hint`; error.id = `${id}-error`; error.setAttribute("role", "alert")
  label.append(title); element.append(label, hint, error, readonlyNotice)
  const state: FieldState = { element, label, title, hint, error, readonlyNotice, control: undefined, kind: undefined,
    current: undefined, text: undefined, listening: false, incomplete: false, changed: () => {}, blur: () => {} }
  state.changed = () => { changed(state) }
  state.blur = () => { state.incomplete = false }
  const draw = withTheme<Presentation>(theme, element, (props, _dark, cause) => {
    if (cause === "show") {paint(state, props)}
  }, document.createElement("span"))
  return { element, content: draw.content, show: props => { draw.show(props) }, close: () => { draw.close(); closeField(state) } }
}

function changed(state: FieldState): void {
  const props = state.current, control = state.control
  if (props === undefined || props.readOnly === true || props.disabled === true || control === undefined) {return}
  if (props.type === "switch") {props.onChange((control as HTMLInputElement).checked)}
  else if (props.type === "number") {
    const raw = control.value
    const complete = /^-?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/iu.test(raw)
    const parsed = complete ? Number(raw) : undefined
    state.incomplete = raw !== "" && (parsed === undefined || !Number.isFinite(parsed))
    props.onChange(parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined)
  } else if (props.type === "date" || props.type === "choice") {props.onChange(control.value)}
}

function attach(state: FieldState, props: Presentation): void {
  if (state.control === undefined) {
    const control = props.type === "long-text" ? document.createElement("textarea") :
      props.type === "choice" ? document.createElement("select") : document.createElement("input")
    if (props.type === "switch") {(control as HTMLInputElement).type = "checkbox"}
    else if (props.type === "date") {(control as HTMLInputElement).type = "date"}
    else if (props.type === "number") {(control as HTMLInputElement).inputMode = "decimal"}
    state.label.append(control); state.control = control; state.kind = props.type
  }
  if (state.kind !== props.type) {throw new CallError("unavailable", "never")}
  if (state.listening) {return}
  if (props.type === "text" || props.type === "long-text") {
    state.text = typedText({ element: state.control as HTMLInputElement | HTMLTextAreaElement, change: value => {
      const current = state.current
      if ((current?.type === "text" || current?.type === "long-text") && current.readOnly !== true && current.disabled !== true) {current.onChange(value)}
    } })
  } else {
    state.control.addEventListener(props.type === "choice" ? "change" : "input", state.changed)
    state.control.addEventListener("blur", state.blur)
  }
  state.listening = true
}

function paint(state: FieldState, props: Presentation): void {
  attach(state, props); state.current = props
  const control = state.control
  if (control === undefined) {return}
  state.title.textContent = props.label
  state.readonlyNotice.textContent = props.readOnly === true ? "Read only" : ""
  state.hint.textContent = props.hint ?? ""; state.hint.hidden = props.hint === undefined
  state.error.textContent = props.error ?? ""; state.error.hidden = props.error === undefined
  control.setAttribute("aria-invalid", props.error === undefined ? "false" : "true")
  const described = [props.hint === undefined ? "" : state.hint.id, props.error === undefined ? "" : state.error.id].filter(Boolean).join(" ")
  if (described) {control.setAttribute("aria-describedby", described);} else {control.removeAttribute("aria-describedby")}
  control.setAttribute("aria-readonly", props.readOnly === true ? "true" : "false")
  control.disabled = props.disabled === true || ((props.type === "choice" || props.type === "switch") && props.readOnly === true)
  if (props.type !== "choice") {
    const input = control as HTMLInputElement | HTMLTextAreaElement
    input.readOnly = props.readOnly === true; input.placeholder = props.placeholder ?? ""
  }
  paintValue(state, props, control)
  if (props.size === undefined) {state.element.removeAttribute("data-size");} else {state.element.setAttribute("data-size", props.size)}
}

function paintValue(state: FieldState, props: Presentation, control: Control): void {
  if (props.type === "choice") {
    const select = control as HTMLSelectElement
    select.replaceChildren(...props.options.map(option => {
      const item = document.createElement("option"); item.value = option.value; item.textContent = option.label; return item
    }))
    select.value = props.value
  } else if (props.type === "switch") {(control as HTMLInputElement).checked = props.value}
  else if (props.type === "text" || props.type === "long-text") {state.text?.render(props.value, props.editTransition)}
  else if (!(props.type === "number" && state.incomplete && props.value === undefined)) {
    const value = props.value === undefined ? "" : String(props.value)
    if (control.value !== value) {control.value = value}
  }
}

function closeField(state: FieldState): void {
  state.current = undefined; state.incomplete = false
  state.text?.close(); state.text = undefined
  if (state.control !== undefined && state.listening && state.kind !== "text" && state.kind !== "long-text") {
    state.control.removeEventListener(state.kind === "choice" ? "change" : "input", state.changed)
    state.control.removeEventListener("blur", state.blur)
  }
  state.listening = false
  if (state.control !== undefined) {state.control.value = ""}
  state.control?.remove(); state.control = undefined; state.kind = undefined
}
