/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineCapability, defineLogic, defineNeeds, defineOperation, defineState } from "../../../src/features/contract/index.ts"
import type { Ctx } from "../../../src/features/contract/index.ts"
import { CallError } from "../../../src/features/errors/index.ts"
import { runLogic } from "../../../src/features/run/index.ts"

const count = defineState("bob/counter/count", { value: Type.Number(), initial: 0 })
const add = defineOperation("bob/counter/add", { input: Type.Null(), output: Type.Null() })
const logic = defineLogic({ count, add })
const refused = (code: string) => (error: unknown) => error instanceof CallError && error.code === code
const addOne = async (_: unknown, ctx: Ctx<{ operation: typeof add }>): Promise<null> => {
  await ctx.state(count).update((n) => n + 1)
  return null
}

test("a cell keeps one object until the value changes and notifies after the write", async () => {
  const list = defineState("bob/counter/list", { value: Type.Array(Type.Number()), initial: [] })
  const put = defineOperation("bob/counter/put", { input: Type.Array(Type.Number()), output: Type.Null() })
  const app = runLogic(defineLogic({ list, put }), {
    handlers: [put.handle("main", { run: async () => ({ run: async (value: readonly number[], ctx: Ctx<{ operation: typeof put }>) => {
      await ctx.state(list).set([...value])
      return null
    } }) })],
  })
  const cell = app.list()
  let heard = 0
  const stop = cell.watch(() => { heard += 1 })
  assert.equal(cell.read(), cell.read())
  await app.put([1])
  const first = cell.read()
  await app.put([1])
  assert.equal(cell.read(), first)
  assert.equal(heard, 1)
  assert.ok(Object.isFrozen(first))
  stop()
  await app.put([2])
  assert.equal(heard, 1)
  await app.close()
  assert.throws(() => cell.watch(() => {}), refused("unavailable"))
})

test("a stored null is read back, not replaced by the initial value", async () => {
  const note = defineState("bob/counter/note", { value: Type.Union([Type.String(), Type.Null()]), initial: "x" })
  const clear = defineOperation("bob/counter/clear", { input: Type.Null(), output: Type.Null() })
  const seen: (string | null)[] = []
  const app = runLogic(defineLogic({ note, clear }), {
    handlers: [clear.handle("main", { run: async () => ({ run: async (_: unknown, ctx: Ctx<{ operation: typeof clear }>) => {
      await ctx.state(note).set(null)
      await ctx.state(note).update((current) => {
        seen.push(current)
        return current
      })
      return null
    } }) })],
  })
  let heard = 0
  app.note().watch(() => { heard += 1 })
  await app.clear(null)
  assert.equal(app.note().read(), null)
  await app.clear(null)
  assert.deepEqual(seen, [null, null])
  assert.equal(heard, 1)
  await app.close()
})

test("a handler file is loaded once and a load error is not cached", async () => {
  let loads = 0
  const app = runLogic(logic, { handlers: [add.handle("main", { run: async () => {
    loads += 1
    if (loads === 1) throw new Error("offline")
    return { run: addOne }
  } })] })
  await assert.rejects(app.add(null), /offline/u)
  await app.add(null)
  await app.add(null)
  assert.equal(loads, 2)
  assert.equal(app.count().read(), 2)
  await app.close()
})

test("missing and doubled handlers, a part named close", async () => {
  const bare = runLogic(logic, { handlers: [] })
  await assert.rejects(bare.add(null), refused("unavailable"))
  await bare.close()
  const handler = add.handle("main", { run: async () => ({ run: addOne }) })
  assert.throws(() => runLogic(logic, { handlers: [handler, handler] }), TypeError)
  assert.throws(() => runLogic(defineLogic({ close: count }), { handlers: [] }), TypeError)
})

test("close aborts the signal and waits until running handlers finish", async () => {
  const wait = defineCapability("acme/clock.wait", { input: Type.Null(), output: Type.Null(), effect: "read" })
  const needs = defineNeeds(wait)
  const gate = Promise.withResolvers<null>()
  const entered = Promise.withResolvers<AbortSignal>()
  const app = runLogic(logic, {
    handlers: [add.handle("main", { uses: needs, run: async () => ({ run: async (_: unknown, ctx: Ctx<{ needs: typeof needs }>) => await ctx.clock.wait(null) }) })],
    capabilities: { "acme/clock.wait": async (_, origin) => {
      entered.resolve(origin.signal)
      return await gate.promise
    } },
  })
  const running = app.add(null)
  const signal = await entered.promise
  let closed = false
  const closing = app.close().then(() => { closed = true })
  await assert.rejects(running, refused("cancelled"))
  assert.equal(signal.aborted, true)
  assert.equal(closed, false)
  await assert.rejects(app.add(null), refused("unavailable"))
  gate.resolve(null)
  await closing
})
