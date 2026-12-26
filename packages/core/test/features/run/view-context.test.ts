/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineReadableState } from "../../../src/features/contract/index.ts"
import { CallError } from "../../../src/features/errors/index.ts"
import { createViewContext } from "../../../src/features/run/index.ts"
import type { Json } from "../../../src/features/manifest/index.ts"
import type { ViewPorts, ViewState } from "../../../src/features/run/index.ts"

const from = { reference: "connection-source-1", plugin: "a/b", version: "1.0.0", contribution: "page" }
const refused = (error: unknown) => error instanceof CallError && error.code === "unavailable"
function setup() {
  const calls: unknown[][] = []
  const listeners = new Set<() => void>()
  let value: Json = 0
  const ports: ViewPorts = {
    call: async (target, input) => { calls.push([target, input]); return "done" },
    state: (_id, _key, initial): ViewState => { value = initial; return { read: () => value, watch: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } } } },
  }
  const controller = new AbortController()
  const view = createViewContext({ uses: ["a/records.read", "a/b/own", "c/d/foreign"], ports, signal: controller.signal, input: {}, ui: {}, from })
  return { ...view, controller, calls, listeners, change: (next: Json) => { value = next; for (const listener of listeners) listener() } }
}

test("view calls only declared operations and prepares stable text with its ephemeral source", async () => {
  const view = setup()
  const read = Reflect.get(view.ctx, "records") as { read: (input: Json) => Promise<Json> }
  await read.read({ id: "1" })
  await view.ctx.call({ op: "a/b/own" }, {})
  await view.ctx.call({ op: "c/d/foreign" }, {})
  await assert.rejects(view.ctx.call({ op: "c/d/absent" }, {}), refused)
  assert.equal(view.calls.length, 3)
  assert.deepEqual(view.ctx.prepare({ op: "a/b/own" }, { z: 1, a: 2 }), view.ctx.prepare({ op: "a/b/own" }, { a: 2, z: 1 }))
  assert.deepEqual(JSON.parse(view.ctx.prepare({ op: "a/b/own" }, {}).prepared), { from, target: "a/b/own", input: {} })
  assert.throws(() => view.ctx.prepare({ op: "c/d/absent" }, {}), refused)
  view.close()
})

test("state handles are stable by canonical key, readonly, and detach before close", async () => {
  const view = setup()
  const state = { id: "a/b/state", initial: 4 }
  const first = view.ctx.state(state, { z: 1, a: 2 })
  assert.equal(first.read(), 4)
  assert.equal(first, view.ctx.state(state, { a: 2, z: 1 }))
  assert.notEqual(first, view.ctx.state(state, "other"))
  assert.equal("set" in first, false)
  let seen = 0
  first.watch(() => { seen += 1 })
  view.change(9)
  assert.equal(first.read(), 9)
  assert.equal(seen, 1)
  view.close()
  assert.equal(view.listeners.size, 0)
  view.change(10)
  assert.equal(seen, 1)
  assert.equal(first.read(), 9)
  assert.throws(() => first.watch(() => {}), refused)
  await assert.rejects(view.ctx.call({ op: "a/b/own" }, {}), refused)
})

test("close cancels a call and abort also detaches an existing state watch", async () => {
  const pending = Promise.withResolvers<Json>()
  const controller = new AbortController()
  const view = createViewContext({ uses: ["a/b/own"], signal: controller.signal, from, input: {}, ui: {}, ports: { call: () => pending.promise, state: () => ({ read: () => null, watch: () => () => {} }) } })
  const call = view.ctx.call({ op: "a/b/own" }, {})
  view.close()
  await assert.rejects(call, (error: unknown) => error instanceof CallError && error.code === "cancelled")
  pending.resolve(1)
  const active = setup()
  active.ctx.state({ id: "a/b/state", initial: 0 }).watch(() => assert.fail("closed listener"))
  active.controller.abort()
  assert.equal(active.listeners.size, 0)
})

test("equal read-only snapshots keep the same reference for rendering", () => {
  const view = setup()
  const state = view.ctx.state({ id: "a/b/items", initial: { items: [1] } })
  const first = state.read()
  assert.equal(state.read(), first)
  view.change({ items: [1] })
  assert.equal(state.read(), first)
  view.change({ items: [2] })
  assert.notEqual(state.read(), first)
  assert.ok(Object.isFrozen(state.read()))
  view.close()
})

test("foreign state starts at its public definition default and malformed descriptors fail before a port", () => {
  const view = setup()
  const foreign = defineReadableState("c/d/foreign-state", { value: Type.String(), initial: "ready" })
  assert.equal(view.ctx.state(foreign).read(), "ready")
  assert.throws(() => view.ctx.state({ id: "c/d/missing-initial" }), TypeError)
  view.close()
})
