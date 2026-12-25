import type { Json, NeedUse } from "../manifest/index.ts"
import type { Described, DescribedContribution, In, Logic, Out, Signal, State } from "../contract/index.ts"
import { createContext } from "./context.ts"
import type { RunPorts } from "./context.ts"
import { createAbort, unavailable, whileLive } from "./signal.ts"

declare const console: { error(...data: readonly unknown[]): void }

export interface Cell<V> { readonly read: () => V; readonly watch: (listener: () => void) => () => void }
export type RunningLogic<P> = { readonly [K in keyof P]: P[K] extends State<infer Key, infer V> ? (...key: [Key] extends [void] ? [] : [key: Key]) => Cell<V> : P[K] extends { readonly op: string } ? (input: In<P[K]>) => Promise<Out<P[K]>> : never } & { readonly close: () => Promise<void> }

type Run = (input: Json, ctx: object) => Promise<Json>
interface Handler { readonly uses: readonly NeedUse[]; readonly load: () => Promise<Run> }
interface LogicState { readonly initial: Json }

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null
const isRun = (value: unknown): value is Run => typeof value === "function"
type Answer = (input: Json, origin: { readonly signal: Signal }) => Promise<unknown>
const isAnswer = (value: unknown): value is Answer => typeof value === "function"
const isContribution = (value: Described): value is DescribedContribution => value.kind === "contribution"
const isState = (value: unknown): value is LogicState & { readonly id: string } =>
  isRecord(value) && "kind" in value && value.kind === "state" && "id" in value && typeof value.id === "string"
const operationOf = (value: unknown): { readonly op: string; readonly uses: readonly NeedUse[] } | undefined =>
  isRecord(value) && "kind" in value && value.kind === "operation" && "op" in value && typeof value.op === "string" && "uses" in value && Array.isArray(value.uses)
    ? { op: value.op, uses: value.uses }
    : undefined

// State is JSON: keep a frozen copy, so that only a write can change what a reader sees.
const frozen = (value: unknown): Json => JSON.parse(JSON.stringify(value), (_, entry: unknown) => Object.freeze(entry))
// The same text for equal keys and values, whatever the order of their fields.
const textOf = (value: Json | undefined): string => JSON.stringify(value ?? null, (_, entry: unknown) =>
  isRecord(entry) && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a < b ? -1 : 1)) : entry)

// A handler file is loaded once; a failed load is tried again next time.
function lazyRun(target: string, load: () => Promise<unknown>): () => Promise<Run> {
  let loaded: Promise<Run> | undefined
  const read = async (): Promise<Run> => {
    const module = await load()
    const run = isRecord(module) && "run" in module ? module.run : undefined
    if (!isRun(run)) {
      throw new TypeError(`handler of "${target}" exports no run function`)
    }
    return run
  }
  return () => {
    loaded ??= read().catch((error: unknown) => {
      loaded = undefined
      throw error
    })
    return loaded
  }
}

function handlersOf(described: readonly Described[], parts: readonly unknown[]): ReadonlyMap<string, Handler> {
  const operations = new Map(parts.flatMap((part) => {
    const operation = operationOf(part)
    return operation === undefined ? [] : [[operation.op, operation.uses] as const]
  }))
  const handlers = new Map<string, Handler>()
  for (const entry of described) {
    if (!isContribution(entry) || entry.action !== "handle" || entry.load === undefined) {
      throw new TypeError("runLogic expects handlers made by operation.handle")
    }
    const { target, load } = entry
    if (handlers.has(target)) {
      throw new TypeError(`operation "${target}" has two handlers`)
    }
    // The uses of the operation if it declares any, else those of the contribution.
    const own = operations.get(target) ?? []
    const uses = own.length > 0 ? own : entry.uses.map((use) => use.use)
    handlers.set(target, { uses, load: lazyRun(target, load) })
  }
  return handlers
}

function memoryState(parts: readonly unknown[], signal: Signal) {
  const states = new Map(parts.filter(isState).map((state) => [state.id, state]))
  const values = new Map<string, Json>()
  const listeners = new Map<string, Set<{ readonly listener: () => void }>>()
  const cells = new Map<string, Cell<Json>>()
  const slot = (id: string, key: Json | undefined): string => `${id} ${textOf(key)}`
  const read = (id: string, key: Json | undefined): Json => {
    const state = states.get(id)
    if (state === undefined) {
      throw unavailable()
    }
    // A stored null is a value, not a missing one.
    const known = values.get(slot(id, key))
    return known === undefined ? state.initial : known
  }
  const write = (id: string, key: Json | undefined, value: Json): Json => {
    const current = read(id, key)
    const next = frozen(value)
    if (textOf(next) === textOf(current)) {
      return current
    }
    const at = slot(id, key)
    values.set(at, next)
    const watching = listeners.get(at)
    for (const entry of watching ?? []) {
      void Promise.resolve().then(() => {
        if (watching?.has(entry) !== true) {
          return
        }
        try {
          entry.listener()
        } catch (error) {
          console.error(`listener of state "${id}" failed`, error)
        }
      })
    }
    return next
  }
  const cell = (id: string, key: Json | undefined): Cell<Json> => {
    const at = slot(id, key)
    const known = cells.get(at) ?? Object.freeze({
      read: () => read(id, key),
      watch: (listener: () => void) => {
        if (signal.aborted) {
          throw unavailable()
        }
        const set = listeners.get(at) ?? new Set()
        const entry = { listener }
        listeners.set(at, set.add(entry))
        return () => {
          set.delete(entry)
        }
      },
    })
    cells.set(at, known)
    return known
  }
  const port: RunPorts["state"] = {
    read: async (id, key) => read(id, key),
    write: async (id, key, value) => {
      write(id, key, value)
    },
    update: async (id, key, next) => write(id, key, next(read(id, key))),
  }
  const clear = (): void => {
    for (const set of listeners.values()) {
      set.clear()
    }
  }
  return { port, cell, clear }
}

export function runLogic<P>(logic: Logic<P>, options: { readonly handlers: readonly Described[]; readonly capabilities?: { readonly [id: string]: (input: never, origin: { readonly signal: Signal }) => Promise<unknown> } }): RunningLogic<P>
export function runLogic(logic: Logic, { handlers: described, capabilities = {} }: { readonly handlers: readonly Described[]; readonly capabilities?: object }): object {
  const parts = isRecord(logic.parts) ? Object.entries(logic.parts) : []
  if (parts.some(([name]) => name === "close")) {
    throw new TypeError(`a logic part cannot be named "close"`)
  }
  const declared = parts.map(([, part]) => part)
  const handlers = handlersOf(described, declared)
  const stop = createAbort()
  const state = memoryState(declared, stop.signal)
  const running = new Set<Promise<unknown>>()
  const answers = new Map(Object.entries(capabilities))

  const handle = async (handler: Handler, input: Json): Promise<Json> => {
    const run = await handler.load()
    if (stop.signal.aborted) {
      throw unavailable()
    }
    const { ctx, close } = createContext({ uses: handler.uses, ports, signal: stop.signal })
    try {
      return await run(input, ctx)
    } finally {
      close()
    }
  }
  const dispatch = async (target: string, input: Json): Promise<Json> => {
    const handler = handlers.get(target)
    if (handler !== undefined) {
      return await handle(handler, input)
    }
    // Only capabilities, named by two segments, are answered by the application.
    const given: unknown = target.split("/").length === 2 ? answers.get(target) : undefined
    if (!isAnswer(given)) {
      throw unavailable()
    }
    const output = await given(input, { signal: stop.signal })
    return output === undefined ? null : frozen(output)
  }
  // close() waits for the work itself, not for the callers it has already cancelled.
  const tracked = (target: string, input: Json): Promise<Json> => {
    const work = dispatch(target, input)
    running.add(work)
    const done = (): void => {
      running.delete(work)
    }
    work.then(done, done)
    return work
  }
  const ports: RunPorts = { call: tracked, state: state.port }

  const members = parts.map(([name, part]): [string, unknown] => {
    if (isState(part)) {
      return [name, (key?: Json) => state.cell(part.id, key)]
    }
    const operation = operationOf(part)
    if (operation === undefined) {
      throw new TypeError(`logic part "${name}" is neither a state nor an operation`)
    }
    return [name, (input: Json) => whileLive(stop.signal, () => tracked(operation.op, input))]
  })
  const close = async (): Promise<void> => {
    stop.abort()
    state.clear()
    while (running.size > 0) {
      await Promise.allSettled([...running])
    }
  }
  return Object.freeze({ ...Object.fromEntries(members), close })
}
