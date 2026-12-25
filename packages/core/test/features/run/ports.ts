import { createContext } from "../../../src/run.ts"
import type { RunPorts } from "../../../src/run.ts"
import type { Json, NeedUse } from "../../../src/index.ts"
import type { Signal } from "../../../src/features/contract/context.ts"

export type Handler = (input: never, ctx: never) => Promise<unknown>
export interface Calls { readonly call: number; readonly write: number }

// In-memory ports, written for the tests: state is kept by ID and key, a call runs the handler with its own ctx.
export function memoryPorts(handlers: Readonly<Record<string, { uses: readonly NeedUse[]; run: Handler }>>, initial: Readonly<Record<string, Json>>, signal: Signal) {
  const values = new Map<string, Json>()
  const counters = { call: 0, write: 0 }
  const at = (id: string, key: Json | undefined) => `${id} ${JSON.stringify(key ?? null)}`
  const read = async (id: string, key: Json | undefined): Promise<Json> => {
    const value = values.get(at(id, key)) ?? initial[id]
    if (value === undefined) throw new Error(`unknown state ${id}`)
    return value
  }
  const write = async (id: string, key: Json | undefined, value: Json): Promise<void> => {
    counters.write += 1
    values.set(at(id, key), value)
  }
  const ports: RunPorts = {
    call: async (target, input) => {
      counters.call += 1
      const handler = handlers[target]
      if (handler === undefined) throw new Error(`no handler ${target}`)
      const { ctx, close } = createContext({ uses: handler.uses, ports, signal })
      try {
        return await handler.run(input as never, ctx as never) as Json
      } finally {
        close()
      }
    },
    state: {
      read,
      write,
      update: async (id, key, next) => {
        const value = next(await read(id, key))
        await write(id, key, value)
        return value
      },
    },
  }
  return { ports, counters, read }
}
