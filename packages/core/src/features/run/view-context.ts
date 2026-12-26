import type { Json } from "../manifest/index.ts"
import { canonicalJson } from "../manifest/canonical-json.ts"
import type { Prepared, Signal } from "../contract/index.ts"
import { capabilityApi, frozenValue, stateIdOf, unreadableSettings } from "./context.ts"
import { createAbort, refused, unavailable, whileLive } from "./signal.ts"

export interface ViewState {
  readonly read: () => Json
  readonly watch: (listener: () => void) => () => void
}
export interface ViewPorts {
  readonly call: (target: string, input: Json) => Promise<Json>
  /** The source starts at initial and isolates listener failures under its subscription name. */
  readonly state: (id: string, key: Json | undefined, initial: Json) => ViewState
}
export interface ViewContextOptions {
  readonly uses: readonly string[]
  readonly ports: ViewPorts
  readonly signal: Signal
  readonly input: Json
  readonly ui: object
  readonly from: { readonly reference: string; readonly plugin: string; readonly version: string; readonly contribution: string }
  readonly settings?: { readonly [name: string]: Json }
}
export interface ViewContext {
  readonly can: Readonly<Record<string, true>>
  readonly call: (operation: { readonly op: string }, input: Json) => Promise<Json>
  readonly prepare: (operation: { readonly op: string }, input: Json) => Prepared
  readonly state: (state: object, key?: Json) => ViewState
  readonly input: Json
  readonly ui: object
  readonly signal: Signal
}

const initialOf = (state: object): Json => {
  if (!("initial" in state)) throw new TypeError("a view state requires its public initial value")
  const value = state.initial
  // Definitions contain JSON. Canonicalization also rejects malformed handwritten descriptors.
  return frozenValue(JSON.parse(canonicalJson(value as Json)) as Json)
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
    let last = frozenValue(source.read())
    let text = canonicalJson(last)
    const read = (): Json => {
      if (live()) {
        const next = source.read()
        const current = canonicalJson(next)
        if (current !== text) { last = frozenValue(next); text = current }
      }
      return last
    }
    const handle: ViewState = Object.freeze({
      read,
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
  const call = (id: string) => (input: Json): Promise<Json> => closed ? refused() : whileLive(owned.signal, () => ports.call(id, input))
  const ctx: ViewContext = Object.freeze({
    ...capabilityApi(ids.filter((id) => !operations.has(id) && id !== "host/settings"), call),
    can: Object.freeze(Object.fromEntries(ids.map((id) => [id, true as const]))),
    call: (operation: { readonly op: string }, input: Json) => operations.has(operation.op) ? call(operation.op)(input) : refused(),
    prepare: (operation: { readonly op: string }, input: Json) => {
      if (closed || !operations.has(operation.op)) throw unavailable()
      return Object.freeze({ prepared: canonicalJson({ from, target: operation.op, input }) })
    },
    state: stateHandles(ports, () => !closed, cleanups),
    input: frozenValue(options.input), ui: options.ui, signal: owned.signal,
    ...(ids.includes("host/settings") ? { settings: settings === undefined ? unreadableSettings() : frozenValue(settings) } : {}),
  })
  signal.addEventListener("abort", close, { once: true })
  if (signal.aborted) close()
  return Object.freeze({ ctx, close })
}
