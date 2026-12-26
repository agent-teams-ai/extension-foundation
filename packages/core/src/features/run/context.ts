import type { Json, NeedUse } from "../manifest/index.ts"
import type { Signal } from "../contract/index.ts"
import { refused, unavailable, whileLive } from "./signal.ts"

export interface RunPorts {
  readonly call: (target: string, input: Json) => Promise<Json>
  readonly state: {
    readonly read: (id: string, key: Json | undefined) => Promise<Json>
    readonly write: (id: string, key: Json | undefined, value: Json) => Promise<void>
    readonly update: (id: string, key: Json | undefined, next: (current: Json) => Json) => Promise<Json>
  }
}

type Guard = <T>(work: () => Promise<T>) => Promise<T>

const reserved: ReadonlySet<string> = new Set(["call", "can", "state", "signal", "prepare", "input", "ui", "settings"])
const settingsId = "host/settings"

// `acme/projects.read` is `ctx.projects.read`, `host/notify` is `ctx.notify`.
export function capabilityApi(ids: readonly string[], call: (id: string) => (input: Json) => Promise<Json>): Readonly<Record<string, unknown>> {
  const api = new Map<string, { readonly id: string; readonly methods?: Map<string, { readonly id: string; readonly run: unknown }> }>()
  const clash = (first: string, second: string): TypeError => new TypeError(`capabilities "${first}" and "${second}" have one name in ctx`)
  for (const id of ids) {
    const [point = "", ...rest] = id.slice(id.indexOf("/") + 1).split(".")
    const name = rest.join(".")
    if (reserved.has(point)) {
      throw new TypeError(`capability "${id}" takes the reserved name "${point}"`)
    }
    const taken = api.get(point)
    if (taken !== undefined && (name === "") !== (taken.methods === undefined)) {
      throw clash(taken.id, id)
    }
    if (name === "") {
      if (taken !== undefined && taken.id !== id) {
        throw clash(taken.id, id)
      }
      api.set(point, { id })
      continue
    }
    const methods = taken?.methods ?? new Map<string, { readonly id: string; readonly run: unknown }>()
    const other = methods.get(name)
    if (other !== undefined && other.id !== id) {
      throw clash(other.id, id)
    }
    methods.set(name, { id, run: call(id) })
    api.set(point, { id: taken?.id ?? id, methods })
  }
  return Object.fromEntries([...api].map(([point, { id, methods }]) => [point,
    methods === undefined ? call(id) : Object.freeze(Object.fromEntries([...methods].map(([name, method]) => [name, method.run])))]))
}

export const stateIdOf = (state: object): string => {
  if (!("id" in state) || typeof state.id !== "string") {
    throw new TypeError("ctx.state expects a described state")
  }
  return state.id
}

const stateHandle = (guard: Guard, ports: RunPorts) => (state: object, key?: Json) => {
  const id = stateIdOf(state)
  return Object.freeze({
    read: () => guard(() => ports.state.read(id, key)),
    set: (value: Json) => guard(() => ports.state.write(id, key, value)),
    update: (next: (current: Json) => Json) => guard(() => ports.state.update(id, key, next)),
  })
}

// Settings arrive with a later step; until then every field refuses.
export const unreadableSettings = (): object => new Proxy(Object.freeze({}), {
  get: (_, field) => {
    if (typeof field === "string") {
      throw unavailable()
    }
    return undefined
  },
})

// A frozen copy of JSON. Not from `contract`: this part runs in a page without TypeBox.
export const frozenValue = (value: Json): Json => {
  if (typeof value !== "object" || value === null) {
    return value
  }
  const items: readonly Json[] | undefined = Array.isArray(value) ? value : undefined
  return Object.freeze(items === undefined
    ? Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, frozenValue(entry)]))
    : items.map(frozenValue))
}

export function createContext(options: {
  readonly uses: readonly NeedUse[]
  readonly ports: RunPorts
  readonly signal: Signal
  /** The values of the settings of the plugin; without them every field of `ctx.settings` refuses. */
  readonly settings?: { readonly [name: string]: Json }
}): { readonly ctx: object; readonly close: () => void } {
  const { uses, ports, signal, settings } = options
  let closed = false
  const guard: Guard = (work) => closed ? refused() : whileLive(signal, work)
  const call = (id: string) => (input: Json) => guard(() => ports.call(id, input))
  const ids = [...new Set(uses.map((use) => use.id))]
  // Three segments name an operation or a state, two name a capability.
  const declared = new Set(ids.filter((id) => id.split("/").length === 3))
  const capabilities = ids.filter((id) => !declared.has(id) && id !== settingsId)
  const ctx = Object.freeze({
    ...capabilityApi(capabilities, call),
    can: Object.freeze(Object.fromEntries([...declared].map((id) => [id, true]))),
    call: (operation: { readonly op: string }, input: Json) =>
      declared.has(operation.op) ? call(operation.op)(input) : refused(),
    prepare: (): never => {
      throw unavailable()
    },
    state: stateHandle(guard, ports),
    signal,
    ...(ids.includes(settingsId) ? { settings: settings === undefined ? unreadableSettings() : frozenValue(settings) } : {}),
  })
  return Object.freeze({
    ctx,
    close: () => {
      closed = true
    },
  })
}
