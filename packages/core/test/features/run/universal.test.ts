/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { runLogic } from "../../../src/run.ts"
import { handlers, history, hide, loadEntries, refresh } from "../contract/chain/universal/logic/index.ts"
import { run as runHide } from "../contract/chain/universal/logic/hide.ts"
import { run as runRefresh } from "../contract/chain/universal/logic/refresh.ts"
import { memoryPorts } from "./ports.ts"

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
