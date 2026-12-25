/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import type { Signal } from "../../../src/features/contract/index.ts"
import type { Json, NeedUse } from "../../../src/features/manifest/index.ts"
import { createContext, runLogic } from "../../../src/features/run/index.ts"
import type { RunPorts } from "../../../src/features/run/index.ts"
import { handlers, history, hide, loadEntries, refresh } from "./chain/universal/logic/index.ts"
import { run as runHide } from "./chain/universal/logic/hide.ts"
import { run as runRefresh } from "./chain/universal/logic/refresh.ts"

type Handler = (input: never, ctx: never) => Promise<unknown>

// In-memory ports, written for the tests: state is kept by ID and key, a call runs the handler with its own ctx.
function memoryPorts(handlers: Readonly<Record<string, { uses: readonly NeedUse[]; run: Handler }>>, initial: Readonly<Record<string, Json>>, signal: Signal) {
  const values = new Map<string, Json>()
  const at = (id: string, key: Json | undefined) => `${id} ${JSON.stringify(key ?? null)}`
  const read = async (id: string, key: Json | undefined): Promise<Json> => {
    const known = values.get(at(id, key))
    const value = known === undefined ? initial[id] : known
    if (value === undefined) throw new Error(`unknown state ${id}`)
    return value
  }
  const write = async (id: string, key: Json | undefined, value: Json): Promise<void> => {
    values.set(at(id, key), value)
  }
  const ports: RunPorts = {
    call: async (target, input) => {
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
  return { ports, read }
}

const input = { subject: "p1" }
const loaded = [{ id: "e1", text: "Created" }]
const load = async () => loaded

test("1. the universal logic answers the same through runLogic and through createContext", async () => {
  const app = runLogic(history, {
    handlers: [...handlers, loadEntries.handle("database", { run: async () => ({ run: load }) })],
  })
  const { ports, read } = memoryPorts({
    [refresh.op]: { uses: [{ id: loadEntries.op }], run: runRefresh },
    [hide.op]: { uses: [], run: runHide },
    [loadEntries.op]: { uses: [], run: load },
  }, { "bob/history/entries": [] }, new AbortController().signal)
  const same = async (): Promise<void> => {
    assert.deepEqual(app.entries(input).read(), await read("bob/history/entries", input))
  }

  await same()
  assert.deepEqual(await app.refresh(input), await ports.call(refresh.op, input))
  assert.deepEqual(app.entries(input).read(), loaded)
  await same()
  assert.deepEqual(await app.hide(input), await ports.call(hide.op, input))
  assert.deepEqual(app.entries(input).read(), [])
  await same()
  await app.close()
})
