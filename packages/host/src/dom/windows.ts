import { CallError } from "@extension-foundation/core/run"
import type { PageElement } from "@extension-foundation/core"

/** Windows a plugin opened through `ctx.ui.open`: at most five live windows for one plugin. */
export const windowLimit = 5
/** How long an application-delivered action remains an authority for opening a window. */
export const actionLimit = 5000

export interface OpenedWindow { readonly close: () => void; readonly closed: Promise<void> }
export interface WindowFace { readonly as: "window" | "menu" | "panel"; readonly input: unknown; readonly near?: PageElement }
/** An application-drawn frame of a window; order, focus and Escape stay with the Host. */
export type WindowFrame = (frame: { readonly title: string; readonly content: HTMLElement; readonly close: () => void }) => HTMLElement
export interface WindowFrames { readonly window?: WindowFrame; readonly menu?: WindowFrame; readonly panel?: WindowFrame }

interface WindowRequest {
  readonly as: "window" | "menu" | "panel"
  readonly title: string
  readonly owner: string
  readonly near?: PageElement
  readonly draw: (body: HTMLElement) => () => void
  readonly frame?: WindowFrame
}
interface Entry {
  readonly owner: string
  readonly element: HTMLElement
  readonly body: HTMLElement
  readonly previous: Element | null
  readonly handle: OpenedWindow
  readonly finish: () => void
  dispose: (() => void) | undefined
  done: boolean
}
interface Gesture { readonly at: number; readonly target: EventTarget | null }
interface State {
  readonly document: Document
  readonly stack: Entry[]
  readonly questions: Set<HTMLElement>
  readonly questionFocus: Map<HTMLElement, HTMLElement>
  gesture: Gesture | undefined
  active: boolean
}

const states = new WeakMap<Document, State>()
const focusable = "a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])"

function install(document: Document, trusted: (event: Event) => boolean): State {
  const state: State = { document, stack: [], questions: new Set(), questionFocus: new Map(), gesture: undefined, active: false }
  const record = (event: Event): void => {
    if (!trusted(event)) {return}
    state.gesture = { at: Date.now(), target: event.target }
    state.active = true
    // A real engine checkpoints microtasks between event listeners; the delivered action
    // stays current for this turn only, so a timer scheduled by the action is not an action.
    setTimeout(() => { state.active = false }, 0)
  }
  for (const type of ["pointerdown", "click", "keydown"]) {document.addEventListener(type, record, true)}
  document.addEventListener("focusin", (event) => {
    for (const question of state.questions) {
      const target = event.target as HTMLElement | null
      if (target !== null && question.contains(target)) {state.questionFocus.set(question, target)}
    }
  }, true)
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !trusted(event)) {return}
    const top = state.stack.at(-1)
    if (top === undefined || questionOpen(state)) {return}
    event.preventDefault(); event.stopPropagation()
    top.finish()
  }, true)
  return state
}
function questionShown(element: HTMLElement): boolean {
  if (!element.isConnected) {return false}
  const dialog = element as HTMLDialogElement
  if (element.tagName === "DIALOG") {return dialog.open}
  try { if (element.matches(":popover-open")) {return true} } catch { /* no popover support */ }
  return element.hasAttribute("popover") === false
}
function questionOpen(state: State): boolean {
  for (const element of state.questions) { if (questionShown(element)) {return true} }
  return false
}
/** Puts the Host's question above every plugin window, keeping its text and focus. */
function raiseQuestion(element: HTMLElement): void {
  const document = element.ownerDocument
  const active = document.activeElement as HTMLElement | null
  const kept = active !== null && active !== element && element.contains(active)
    ? active : (stateOf(document).questionFocus.get(element) ?? null)
  const dialog = element as HTMLDialogElement
  if (element.tagName === "DIALOG" && typeof dialog.showModal === "function") {
    if (dialog.open) {dialog.close()}
    dialog.showModal()
  } else if (typeof (element as HTMLElement & { showPopover?: () => void }).showPopover === "function") {
    if (element.getAttribute("popover") === null) {element.setAttribute("popover", "manual")}
    try { element.showPopover() } catch { /* already shown */ }
  } else if (element.tagName === "DIALOG") {
    element.remove(); document.body.append(element); element.setAttribute("open", "")
  } else {
    element.remove(); document.body.append(element)
  }
  if (kept !== null && kept.isConnected) {
    try { kept.focus({ preventScroll: true }) } catch { kept.focus() }
  }
}
/** Registers a Host question: it stays above plugin windows, also those opened later. */
export function openQuestion(element: HTMLElement): () => void {
  const state = stateOf(element.ownerDocument)
  state.questions.add(element)
  raiseQuestion(element)
  return () => { state.questions.delete(element) }
}
function stateOf(document: Document, trusted: (event: Event) => boolean = (event) => event.isTrusted): State {
  let state = states.get(document)
  if (state === undefined) { state = install(document, trusted); states.set(document, state) }
  return state
}

function placeOf(place: unknown, owner: string): { readonly id: string } {
  if (typeof place !== "object" || place === null) {throw new CallError("denied", "never")}
  const shape = place as { readonly kind?: unknown; readonly id?: unknown; readonly place?: unknown }
  if (shape.kind !== "place" || typeof shape.id !== "string" || shape.place !== "window") {throw new CallError("denied", "never")}
  if (shape.id.split("/").slice(0, 2).join("/") !== owner) {throw new CallError("denied", "never")}
  return { id: shape.id }
}

function firstFocusable(root: ParentNode): HTMLElement | null {
  const direct = root.querySelector<HTMLElement>(focusable)
  if (direct !== null) {return direct}
  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    if (element.shadowRoot !== null) {
      const nested = firstFocusable(element.shadowRoot)
      if (nested !== null) {return nested}
    }
  }
  return null
}
function focusInto(element: HTMLElement): void {
  const target = firstFocusable(element) ?? element
  try { target.focus({ preventScroll: true }) }
  catch { target.focus() }
}

/** One document-wide owner of window order, focus, Escape and closing. */
export function windowHostFor(document: Document, trusted?: (event: Event) => boolean) {
  const state = stateOf(document, trusted)
  const live = (owner: string): number => state.stack.filter((entry) => entry.owner === owner).length
  const open = (request: WindowRequest): OpenedWindow => {
    if (live(request.owner) >= windowLimit) {throw new CallError("limited", "later")}
    const as = request.as
    const body = document.createElement("div")
    body.setAttribute("data-plugin-window-body", "")
    let entry!: Entry
    const element = request.frame === undefined ? document.createElement(as === "window" ? "dialog" : "div")
      : request.frame({ title: request.title, content: body, close: () => { entry.finish() } })
    if (request.frame === undefined) {element.append(body)}
    element.setAttribute("data-plugin-window", request.owner)
    element.setAttribute("data-plugin-window-kind", as)
    if (element.getAttribute("aria-label") === null) {element.setAttribute("aria-label", request.title)}
    element.tabIndex = -1
    const previous = document.activeElement
    let resolve!: () => void
    const closed = new Promise<void>((yes) => { resolve = yes })
    entry = { owner: request.owner, element, body, previous, done: false, dispose: undefined,
      handle: { close: () => entry.finish(), closed },
      finish: () => {
        if (entry.done) {return}
        entry.done = true
        const index = state.stack.indexOf(entry)
        if (index >= 0) {state.stack.splice(index, 1)}
        try { entry.dispose?.() } catch (error) { /* the opener reports its own content errors */ }
        if (as === "window") {
          if (typeof (element as HTMLDialogElement).close === "function" && (element as HTMLDialogElement).open) {(element as HTMLDialogElement).close()}
        } else if (typeof (element as HTMLElement & { hidePopover?: () => void }).hidePopover === "function") {
          try { (element as HTMLElement & { hidePopover: () => void }).hidePopover() } catch { /* already hidden */ }
        }
        element.remove()
        const back = previous as HTMLElement | null
        if (back !== null && typeof back.focus === "function" && back.isConnected) { back.focus() }
        resolve()
      } }
    state.stack.push(entry)
    document.body.append(element)
    if (request.frame !== undefined) {
      element.setAttribute("data-plugin-window-frame", as)
    } else if (as === "window") {
      if (typeof (element as HTMLDialogElement).showModal === "function") {(element as HTMLDialogElement).showModal()}
      else {element.setAttribute("open", "")}
    } else {
      element.setAttribute("popover", as === "menu" ? "auto" : "manual")
      if (typeof (element as HTMLElement & { showPopover?: () => void }).showPopover === "function") {
        (element as HTMLElement & { showPopover: () => void }).showPopover()
      }
    }
    entry.element.addEventListener("toggle", (event) => {
      if ((event as Event & { newState?: string }).newState === "closed") {entry.finish()}
    })
    entry.element.addEventListener("close", () => { entry.finish() })
    try { entry.dispose = request.draw(body) }
    catch (error) { entry.finish(); throw error }
    const activeNow = document.activeElement as HTMLElement | null
    const questionFocus = activeNow !== null && [...state.questions].some((question) => question.contains(activeNow)) ? activeNow : null
    focusInto(element)
    for (const question of state.questions) { if (question !== element) { raiseQuestion(question) } }
    if (questionFocus !== null && questionFocus.isConnected) {
      try { questionFocus.focus({ preventScroll: true }) } catch { questionFocus.focus() }
    }
    return entry.handle
  }
  return { open, live,
    closeOwner: (owner: string): void => {
      for (const entry of state.stack.filter((value) => value.owner === owner)) {entry.finish()}
    } }
}

export interface WindowOpener {
  readonly open: (place: unknown, face: WindowFace) => OpenedWindow
}
/** The `ctx.ui.open` port of one view: own place, kind window, limit and user action. */
export function windowOpener(options: {
  readonly document: Document
  readonly owner: string
  readonly container: Element | undefined | (() => Element | undefined)
  readonly live: () => boolean
  readonly trusted?: (event: Event) => boolean
  readonly draw: (placeId: string, input: unknown, body: HTMLElement) => () => void
  readonly frames?: WindowFrames
}): WindowOpener {
  const host = windowHostFor(options.document, options.trusted)
  return { open: (place, face) => {
    if (!options.live()) {throw new CallError("unavailable", "never")}
    const { id } = placeOf(place, options.owner)
    if (host.live(options.owner) >= windowLimit) {throw new CallError("limited", "later")}
    const state = stateOf(options.document, options.trusted)
    const gesture = state.gesture
    const target = gesture?.target
    const container = typeof options.container === "function" ? options.container() : options.container
    const inside = target !== null && target !== undefined && container !== undefined &&
      (container === target || container.contains(target as Node))
    if (!state.active || gesture === undefined || Date.now() - gesture.at > actionLimit || !inside) {
      throw new CallError("denied", "never", { reason: "no-user-action" })
    }
    const frame = options.frames?.[face.as]
    return host.open({ as: face.as, title: id, owner: options.owner,
      ...(face.near === undefined ? {} : { near: face.near }),
      ...(frame === undefined ? {} : { frame }),
      draw: (body) => options.draw(id, face.input, body) })
  } }
}
