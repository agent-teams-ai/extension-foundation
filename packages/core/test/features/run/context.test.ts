/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import type { Json, NeedUse } from "../../../src/features/manifest/index.ts"
import { attempt, CallError } from "../../../src/features/errors/index.ts"
import { createContext } from "../../../src/features/run/index.ts"
import type { RunPorts } from "../../../src/features/run/index.ts"

interface Cell { read(): Promise<Json>; set(value: Json): Promise<void>; update(next: (current: Json) => Json): Promise<Json> }
interface Ctx {
  readonly projects: { read(input: Json): Promise<Json> }
  notify(input: Json): Promise<Json>
  call(operation: { op: string }, input: Json): Promise<Json>
  prepare(operation: { op: string }, input: Json): unknown
  readonly can: Readonly<Record<string, true>>
  state(state: object, ...key: Json[]): Cell
  readonly settings: Readonly<Record<string, unknown>>
  readonly signal: AbortSignal
}

const uses: readonly NeedUse[] = [
  { id: "acme/projects.read" }, { id: "host/notify" }, { id: "host/settings" },
  { id: "acme/tasks/create" }, { id: "acme/meetings/refreshed" },
]
const state = { id: "bob/history/entries" }

const build = (answer: () => Promise<Json> = async () => "ok", declared: readonly NeedUse[] = uses) => {
  const seen: unknown[][] = []
  const note = async (...entry: unknown[]): Promise<Json> => {
    seen.push(entry)
    return await answer()
  }
  const ports: RunPorts = {
    call: (target, input) => note("call", target, input),
    state: {
      read: (id, key) => note("read", id, key),
      write: async (id, key, value) => { await note("write", id, key, value) },
      update: (id, key, next) => note("update", id, key, next(1)),
    },
  }
  const controller = new AbortController()
  const { ctx, close } = createContext({ uses: declared, ports, signal: controller.signal })
  return { ctx: ctx as Ctx, close, controller, seen }
}

const refused = (code: string) => (error: unknown) => error instanceof CallError && error.code === code

const everyMethod = (ctx: Ctx): readonly (() => Promise<unknown>)[] => [
  () => ctx.projects.read({}), () => ctx.notify({}), () => ctx.call({ op: "acme/tasks/create" }, {}),
  () => ctx.state(state).read(), () => ctx.state(state).set(1), () => ctx.state(state).update((n) => n),
  async () => ctx.prepare({ op: "acme/tasks/create" }, {}),
]

test("ctx sends capabilities, operations and states to the ports", async () => {
  const { ctx, seen } = build()
  await ctx.projects.read({ id: "1" })
  await ctx.notify({ title: "t" })
  await ctx.call({ op: "acme/tasks/create" }, { title: "x" })
  await ctx.state(state, "k").read()
  await ctx.state(state).set(2)
  await ctx.state(state).update((n) => Number(n) + 1)
  assert.deepEqual(seen, [
    ["call", "acme/projects.read", { id: "1" }], ["call", "host/notify", { title: "t" }], ["call", "acme/tasks/create", { title: "x" }],
    ["read", state.id, "k"], ["write", state.id, undefined, 2], ["update", state.id, undefined, 2],
  ])
  assert.deepEqual(ctx.can, { "acme/tasks/create": true, "acme/meetings/refreshed": true })
  await assert.rejects(ctx.call({ op: "acme/tasks/remove" }, {}), refused("unavailable"))
  assert.throws(() => ctx.prepare({ op: "acme/tasks/create" }, {}), refused("unavailable"))
  assert.throws(() => ctx.settings["token"], refused("unavailable"))
})

test("2. a saved ctx is unavailable after close", async () => {
  const { ctx, close, seen } = build()
  close()
  for (const method of everyMethod(ctx)) await assert.rejects(method(), refused("unavailable"))
  assert.deepEqual(seen, [])
})

test("a call in flight is cancelled by the signal, a new one is unavailable and reaches no port", async () => {
  const gate = Promise.withResolvers<Json>()
  const { ctx, controller, seen } = build(() => gate.promise)
  const running = ctx.projects.read({})
  controller.abort()
  await assert.rejects(running, refused("cancelled"))
  gate.reject(new Error("late"))
  for (const method of everyMethod(ctx)) await assert.rejects(method(), refused("unavailable"))
  assert.equal(seen.length, 1)
})

test("reserved and repeated short names are TypeError", () => {
  for (const name of ["call", "can", "state", "signal", "prepare", "input", "ui", "settings"]) {
    assert.throws(() => build(undefined, [{ id: `acme/${name}.read` }]), TypeError)
    assert.throws(() => build(undefined, [{ id: `acme/${name}` }]), TypeError)
  }
  assert.throws(() => build(undefined, [{ id: "acme/projects.read" }, { id: "bob/projects.read" }]), /acme\/projects\.read.*bob\/projects\.read/u)
  assert.throws(() => build(undefined, [{ id: "host/notify" }, { id: "bob/notify.send" }]), TypeError)
  assert.doesNotThrow(() => build(undefined, [{ id: "acme/projects.read" }, { id: "acme/projects.read" }, { id: "bob/projects.list" }]))
})

test("attempt returns a refusal as a value and lets other errors pass", async () => {
  assert.deepEqual(await attempt(Promise.resolve(1)), { ok: true, value: 1 })
  assert.deepEqual(await attempt(Promise.reject(new CallError("failed", "never", { reason: "x" }))), { ok: false, code: "failed", detail: { reason: "x" } })
  await assert.rejects(attempt(Promise.reject(new TypeError("bug"))), TypeError)
})

test("a refused call that nobody awaits is not an unhandled rejection", async () => {
  const waiting = build(() => new Promise<Json>(() => {}))
  void waiting.ctx.notify({})
  void waiting.ctx.call({ op: "bob/tasks/undeclared" }, {})
  waiting.controller.abort()
  void waiting.ctx.notify({})
  const closed = build()
  closed.close()
  for (const method of everyMethod(closed.ctx).slice(0, -1)) {
    void method()
  }
  await new Promise(setImmediate)
})

test("given settings are a frozen object; without them a field refuses", () => {
  const controller = new AbortController()
  const ports = { call: async () => null, state: { read: async () => null, write: async () => {}, update: async () => null } }
  const make = (settings?: { readonly [name: string]: Json }) =>
    createContext({ uses: [{ id: "host/settings" }], ports, signal: controller.signal, ...(settings === undefined ? {} : { settings }) }).ctx as Ctx
  const ctx = make({ name: "Ann", tags: ["a"] })
  assert.deepEqual(ctx.settings, { name: "Ann", tags: ["a"] })
  assert.ok(Object.isFrozen(ctx.settings) && Object.isFrozen(ctx.settings["tags"]))
  assert.throws(() => make().settings["name"], refused("unavailable"))
  const without = createContext({ uses: [], ports, signal: controller.signal, settings: { name: "Ann" } }).ctx
  assert.ok(!("settings" in without))
})
