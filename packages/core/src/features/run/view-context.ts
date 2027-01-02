import type { Json } from "../manifest/index.ts"
import { canonicalJson } from "../manifest/canonical-json.ts"
import type { PageElement, Place, Prepared, Signal, ReadonlyViewState, ViewSnapshot, Ui } from "../contract/index.ts"
import type { CallError } from "../errors/index.ts"
import { capabilityApi, frozenValue, stateIdOf, unreadableSettings } from "./context.ts"
import { createAbort, refused, unavailable, whileLive } from "./signal.ts"

export interface ViewState extends ReadonlyViewState<Json> {}
/** A standalone source may have no Host continuity metadata. */
export interface ViewSource {
  readonly read: () => Json
  readonly snapshot?: () => ViewSnapshot<Json>
  readonly watch: (listener: () => void) => () => void
}
export interface ViewPorts {
  readonly call: (target: string, input: Json) => Promise<Json>
  /** The source starts at initial and isolates listener failures under its subscription name. */
  readonly state: (id: string, key: Json | undefined, initial: Json) => ViewSource
}
export interface ViewContextOptions {
  readonly uses: readonly string[]
  readonly ports: ViewPorts
  readonly signal: Signal
  readonly input: Json
  readonly ui: Ui
  readonly from: { readonly reference: string; readonly plugin: string; readonly version: string; readonly contribution: string }
  readonly settings?: { readonly [name: string]: Json }
  /** Trusted adapter cancellation policy, never inferred from an external signal's reason. */
  readonly abortFailure?: () => CallError | undefined
}
export interface ViewContext {
  readonly can: Readonly<Record<string, true>>
  readonly call: (operation: { readonly op: string }, input: Json) => Promise<Json>
  readonly prepare: (operation: { readonly op: string }, input: Json) => Prepared
  readonly state: (state: object, key?: Json) => ViewState
  readonly input: Json
  readonly ui: Ui
  readonly signal: Signal
}

const initialOf = (state: object): Json => {
  if (!("initial" in state)) throw new TypeError("a view state requires its public initial value")
  const value = state.initial
  // Definitions contain JSON. Canonicalization also rejects malformed handwritten descriptors.
  return frozenValue(JSON.parse(canonicalJson(value as Json)) as Json)
}

function snapshotOf(source: ViewSource, live: () => boolean) {
  const take = (): ViewSnapshot<Json> => source.snapshot?.() ?? { value: source.read() }
  const encode = (frame: ViewSnapshot<Json>) => canonicalJson([frame.value, frame.drafts === undefined ? null : frame.drafts.map(({ field, match }) => [field, match])])
  const freeze = (frame: ViewSnapshot<Json>): ViewSnapshot<Json> => Object.freeze({
    value: frozenValue(frame.value), ...(frame.drafts === undefined ? {} : { drafts: Object.freeze(frame.drafts.map((draft) => Object.freeze({ ...draft }))) }),
  })
  let last = freeze(take())
  let text = encode(last)
  const refresh = (): void => {
    if (!live()) return
    const next = take()
    const current = encode(next)
    if (current !== text) { last = freeze(next); text = current }
  }
  const read = (): Json => { refresh(); return last.value }
  const snapshot = (): ViewSnapshot<Json> => {
    if (!live()) throw unavailable()
    refresh()
    return last
  }
  return { read, snapshot }
}

function stateHandles(ports: ViewPorts, live: () => boolean, cleanups: Set<() => void>) {
  const handles = new Map<string, ViewState>()
  return (state: object, key?: Json): ViewState => {
    const id = stateIdOf(state)
    const name = canonicalJson([id, key === undefined ? [] : [key]])
    const previous = handles.get(name)
    if (previous !== undefined) return previous
    if (!live()) throw unavailable()
    const source = ports.state(id, key === undefined ? undefined : frozenValue(key), initialOf(state))
    const { read, snapshot } = snapshotOf(source, live)
    const handle: ViewState = Object.freeze({
      read, snapshot,
      watch: (listener: () => void) => {
        if (!live()) throw unavailable()
        let active = true
        const detach = source.watch(() => {
          if (!active || !live()) return
          read()
          listener()
        })
        const stop = (): void => { if (active) { active = false; cleanups.delete(stop); detach() } }
        if (live()) cleanups.add(stop)
        else stop()
        return stop
      },
    })
    handles.set(name, handle)
    return handle
  }
}

/** A cooperative view facade. Its ports retain all authorization and source-lifetime checks. */
export function createViewContext(options: ViewContextOptions): { readonly ctx: ViewContext; readonly close: () => void } {
  const { ports, signal, settings } = options
  const from = Object.freeze({ ...options.from })
  const owned = createAbort()
  const cleanups = new Set<() => void>()
  let closed = false
  const close = (): void => {
    if (closed) return
    closed = true
    owned.abort()
    signal.removeEventListener("abort", close)
    for (const stop of cleanups) stop()
  }
  const ids = [...new Set(options.uses)]
  const operations = new Set(ids.filter((id) => id.split("/").length === 3))
  const call = (id: string) => (input: Json): Promise<Json> => closed ? refused() : whileLive(owned.signal, () => ports.call(id, input), options.abortFailure)
  const content = options.ui.content
  const ctx: ViewContext = Object.freeze({
    ...capabilityApi(ids.filter((id) => !operations.has(id) && id !== "host/settings"), call),
    can: Object.freeze(Object.fromEntries(ids.map((id) => [id, true as const]))),
    call: (operation: { readonly op: string }, input: Json) => operations.has(operation.op) ? call(operation.op)(input) : refused(),
    prepare: (operation: { readonly op: string }, input: Json) => {
      if (closed || !operations.has(operation.op)) throw unavailable()
      return Object.freeze({ prepared: canonicalJson({ from, target: operation.op, input }) })
    },
    state: stateHandles(ports, () => !closed, cleanups),
    input: frozenValue(options.input), ui: Object.freeze({
      get root() { return options.ui.root },
      get styles() { return options.ui.styles },
      get overlay() { return options.ui.overlay },
      ...(content === undefined ? {} : { get content() { return content } }),
      place: <I>(element: PageElement, place: Place<I, unknown>, input: I) => options.ui.place(element, place, input),
      open: <I>(place: Place<I, { readonly title: string }>, opened: { readonly as: "window" | "menu" | "panel"; readonly input: I; readonly near?: PageElement }) => {
        if (closed) throw unavailable()
        const handle = options.ui.open(place, opened)
        const stop = (): void => handle.close()
        cleanups.add(stop)
        void handle.closed.then(() => cleanups.delete(stop), () => cleanups.delete(stop))
        return handle
      },
      theme: {
      read: () => { if (closed) throw unavailable(); return options.ui.theme.read() },
      watch: (listener: () => void) => {
        if (closed) throw unavailable()
        let active = true
        const detach = options.ui.theme.watch(() => { if (active && !closed) listener() })
        const stop = () => { if (active) { active = false; cleanups.delete(stop); detach() } }
        if (closed) stop(); else cleanups.add(stop)
        return stop
      },
    } }), signal: owned.signal,
    ...(ids.includes("host/settings") ? { settings: settings === undefined ? unreadableSettings() : frozenValue(settings) } : {}),
  })
  signal.addEventListener("abort", close, { once: true })
  if (signal.aborted) close()
  return Object.freeze({ ctx, close })
}
