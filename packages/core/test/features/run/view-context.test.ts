import { JSDOM } from "jsdom"
/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { definePoint, defineReadableState, tab } from "../../../src/features/contract/index.ts"
import type { PageElement, Place, Ui } from "../../../src/features/contract/index.ts"
import { CallError } from "../../../src/features/errors/index.ts"
import { createViewContext } from "../../../src/features/run/index.ts"
import type { Json } from "../../../src/features/manifest/index.ts"
import type { DraftMatch, ReadonlyViewState, ViewSnapshot, ViewPorts, ViewSource } from "../../../src/features/run/index.ts"

const testDocument = new JSDOM("<!doctype html><html><head></head><body></body></html>").window.document
const ui = {
  root: testDocument, styles: testDocument.head, overlay: testDocument.body,
  place: (): never => { throw new Error("unused") },
  open: (): never => { throw new Error("unused") },
  theme: { read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {} },
}
const from = { reference: "connection-source-1", plugin: "a/b", version: "1.0.0", contribution: "page" }
const refused = (error: unknown) => error instanceof CallError && error.code === "unavailable"
function setup() {
  const calls: unknown[][] = []
  const listeners = new Set<() => void>()
  let value: Json = 0
  const ports: ViewPorts = {
    call: async (target, input) => { calls.push([target, input]); return "done" },
    state: (_id, _key, initial): ViewSource => { value = initial; return { read: () => value, watch: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } } } },
  }
  const controller = new AbortController()
  const view = createViewContext({ uses: ["a/records.read", "a/b/own", "c/d/foreign"], ports, signal: controller.signal, input: {}, ui, from })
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
  const first: ReadonlyViewState<Json> = view.ctx.state(state, { z: 1, a: 2 })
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
  const view = createViewContext({ uses: ["a/b/own"], signal: controller.signal, from, input: {}, ui, ports: { call: () => pending.promise, state: () => ({ read: () => null, watch: () => () => {} }) } })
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

test("only a trusted adapter may preserve an uncertain abort; external signal reasons never choose a call result", async () => {
  const options = { uses: ["a/b/own"], from, input: {}, ui, ports: {
    call: () => new Promise<Json>(() => {}), state: () => ({ read: () => null, watch: () => () => {} }),
  } }
  const external = new AbortController()
  const ordinary = createViewContext({ ...options, signal: external.signal })
  const cancelled = ordinary.ctx.call({ op: "a/b/own" }, {})
  external.abort(new CallError("forged-host-answer", "never"))
  await assert.rejects(cancelled, error => error instanceof CallError && error.code === "cancelled" && error.retry === "later")
  const controller = new AbortController(), failure = new CallError("failed", "never", { reason: "connection" })
  const trusted = createViewContext({ ...options, signal: controller.signal, abortFailure: () => failure })
  const uncertain = trusted.ctx.call({ op: "a/b/own" }, {})
  controller.abort()
  await assert.rejects(uncertain, error => error === failure)
})

test("view snapshot keeps value and draft hints in one frame and refuses stale closed access", () => {
  const drafts: readonly DraftMatch[] = [{ field: "/text", match: "one" }]
  let frame = { value: { text: "first" }, drafts }
  let reads = 0
  const listeners = new Set<() => void>()
  const view = createViewContext({ uses: [], signal: new AbortController().signal, from, input: {}, ui, ports: {
    call: async () => null,
    state: () => ({ read: () => { reads += 1; return frame.value }, snapshot: () => frame,
      watch: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } } }),
  } })
  const state = view.ctx.state({ id: "a/b/state", initial: { text: "" } })
  const first = state.snapshot()
  assert.deepEqual(first, frame)
  assert.equal(state.read(), first.value)
  assert.equal(state.snapshot(), first)
  frame = { value: { text: "next" }, drafts: [{ field: "/text", match: "two" }] }
  const next = state.snapshot()
  assert.deepEqual(next, frame)
  assert.notEqual(next, first)
  assert.equal(Object.isFrozen(next.drafts?.[0]), true)
  assert.equal(reads, 0, "paired source is never combined with a separate value read")
  view.close()
  assert.throws(() => state.snapshot(), refused)
})


test("an authorized empty draft list differs from initial data with an equal value", () => {
  let frame: ViewSnapshot<Json> = { value: "same" }
  const view = createViewContext({ uses: [], signal: new AbortController().signal, from, input: {}, ui, ports: {
    call: async () => null, state: () => ({ read: () => frame.value, snapshot: () => frame, watch: () => () => {} }),
  } })
  const state = view.ctx.state({ id: "a/b/state", initial: "same" })
  const initial = state.snapshot()
  assert.equal(initial.drafts, undefined)
  frame = { value: "same", drafts: [] }
  const authorized = state.snapshot()
  assert.notEqual(authorized, initial)
  assert.deepEqual(authorized.drafts, [])
  assert.equal(state.read(), "same")
  view.close()
})

test("view closes its theme subscriptions without closing the borrowed source", () => {
  const listeners = new Set<() => void>()
  const source = { read: ui.theme.read, watch: (listener: () => void) => {
    listeners.add(listener); return () => { listeners.delete(listener) }
  } }
  const controller = new AbortController()
  const view = createViewContext({ uses: [], input: {}, ui: { ...ui, theme: source }, from, signal: controller.signal,
    ports: { call: async () => null, state: () => ({ read: () => null, watch: () => () => {} }) } })
  let notifications = 0
  view.ctx.ui.theme.watch(() => { notifications++ })
  for (const listener of listeners) listener()
  assert.equal(notifications, 1)
  view.close(); view.close()
  assert.equal(listeners.size, 0)
  assert.equal(source.read().dark, false)
  assert.throws(() => view.ctx.ui.theme.watch(() => {}), refused)
})

test("view delegates a class UI's prototype accessors and place receiver", () => {
  const point = definePoint("a/b/tabs", { kind: tab, input: Type.Object({ title: Type.String() }) })
  const element = testDocument.createElement("div")
  const calls: unknown[][] = []
  const release = () => { calls.push(["released"]) }
  class ClassUi implements Ui {
    #document = testDocument
    #calls = calls
    readonly theme = ui.theme
    get root() { return this.#document }
    get styles() { return this.#document.head }
    get overlay() { return this.#document.body }
    get content() { return this.#document.body }
    place<I>(placed: PageElement, target: Place<I, unknown>, input: I) {
      this.#calls.push([placed, target, input])
      return release
    }
    open<I>(_place: Place<I, { readonly title: string }>, _options: { readonly as: "window" | "menu" | "panel"; readonly input: I }):
    { readonly close: () => void; readonly closed: Promise<void> } { throw new Error("unused") }
  }
  const source = new ClassUi()
  const view = createViewContext({ uses: [], input: {}, ui: source, from, signal: new AbortController().signal,
    ports: { call: async () => null, state: () => ({ read: () => null, watch: () => () => {} }) } })
  assert.equal(view.ctx.ui.root, testDocument)
  assert.equal(view.ctx.ui.styles, testDocument.head)
  assert.equal(view.ctx.ui.overlay, testDocument.body)
  assert.equal(view.ctx.ui.content, testDocument.body)
  const input = { title: "Board" }
  assert.equal(view.ctx.ui.place(element, point, input), release)
  assert.deepEqual(calls, [[element, point, input]])
  release()
  assert.deepEqual(calls[1], ["released"])
  view.close()
})
