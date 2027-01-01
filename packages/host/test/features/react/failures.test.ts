import assert from "node:assert/strict"
import test from "node:test"
import { act, createElement, memo } from "react"
import { components } from "@extension-foundation/core/ui"
import { component, Text, Stack, Place as Nested } from "@extension-foundation/core/ui/react"
import { Place } from "../../../src/react/index.ts"
import { clock, deferred, Failure, fixture, item, page, plugin, point } from "./support.ts"

test("timer setup failure closes the acquired attachment exactly once", async () => {
  const f = fixture()
  const failure = new Error("timer setup failed")
  const built = plugin({ a: () => deferred<unknown>().promise })
  f.place("app/main/tabs").write([item("a")])
  const p = await page({ client: f.client, components: {}, timer: { after: () => { throw failure } },
    builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure },
  createElement(Place, { point, input: {} }))
  try {
    assert.match(p.container.textContent ?? "", /One:error/u)
    assert.equal(f.attachments.length, 1)
    assert.equal(f.attachments[0]!.closed, 1)
  } finally { await p.close() }
  assert.equal(f.attachments[0]!.closed, 1)
})

test("timer cancellation failure still closes the attachment once and preserves the error", async () => {
  const f = fixture()
  const failure = new Error("timer cancellation failed")
  const built = plugin({ a: () => deferred<unknown>().promise })
  f.place("app/main/tabs").write([item("a")])
  const p = await page({ client: f.client, components: {}, timer: { after: () => () => { throw failure } },
    builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure },
  createElement(Place, { point, input: {} }))
  assert.equal(f.attachments.length, 1)
  await assert.rejects(p.close(), error => error === failure)
  assert.equal(f.attachments[0]!.closed, 1)
})

test("timer cancellation and attachment close failures are both retained", async () => {
  const f = fixture()
  const failure = new Error("timer cancellation failed")
  const closeFailure = new Error("attachment close failed")
  const client: typeof f.client = { ...f.client, view: (...args) => {
    const owned = f.client.view(...args)
    return { ...owned, close: () => { owned.close(); throw closeFailure } }
  } }
  const built = plugin({ a: () => deferred<unknown>().promise })
  f.place("app/main/tabs").write([item("a")])
  const p = await page({ client, components: {}, timer: { after: () => () => { throw failure } },
    builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure },
  createElement(Place, { point, input: {} }))
  await assert.rejects(p.close(), error => error instanceof AggregateError && error.cause === closeFailure &&
    error.errors[0] === failure && error.errors[1] === closeFailure)
  assert.equal(f.attachments[0]!.closed, 1)
})

test("one drawing failure and one timeout preserve their neighbor; repeat loads again", async () => {
  const f = fixture()
  const time = clock()
  let attempts = 0
  const never = deferred<unknown>()
  const built = plugin({ a: async () => ({ default: () => "healthy" }),
    b: async () => { attempts++; return { default: () => { if (attempts === 1) throw new Error("broken"); return "recovered" } } },
    c: () => never.promise })
  f.place("app/main/tabs").write([item("a"), item("b"), item("c")])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    assert.match(p.container.textContent ?? "", /healthy.*One:error/u)
    await act(async () => time.expire())
    assert.match(p.container.textContent ?? "", /healthy.*One:error.*One:timeout/u)
    const button = p.container.querySelector("button")
    assert.ok(button)
    await act(async () => button.click())
    assert.equal(attempts, 2)
    assert.match(p.container.textContent ?? "", /healthy.*recovered/u)
  } finally { await p.close() }
  assert.ok(f.attachments.every(({ closed }) => closed === 1))
})

test("missing component and mismatched build fail locally without losing a healthy view", async () => {
  const f = fixture()
  const time = clock()
  let staleLoads = 0
  const built = plugin({ a: async () => ({ default: () => "healthy" }),
    b: async () => ({ default: () => createElement(Stack) }),
    c: async () => { staleLoads++; return { default: () => "stale" } } })
  f.place("app/main/tabs").write([item("a"), item("b"), { ...item("c"), version: "2.0.0" }])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    assert.match(p.container.textContent ?? "", /healthy.*One:component.*One:no-view/u)
    assert.equal(staleLoads, 0)
  } finally { await p.close() }
})

test("a built-in view opens its own place filled by another plugin; a foreign point is rejected", async () => {
  const f = fixture()
  const time = clock()
  const ownPoint = { ...point, link: () => ({ target: "acme/one/inner" }) }
  const built = plugin({ a: async () => ({ default: () => createElement(Nested, { point: ownPoint, input: {} }) }),
    b: async () => ({ default: () => createElement(Nested, { point, input: {} }) }) })
  const other = { ...plugin({ child: async () => ({ default: () => "nested" }) }), id: "other/two" }
  f.place("app/main/tabs").write([item("a"), item("b")])
  f.place("acme/one/inner").write([{ ...item("child"), plugin: "other/two", contribution: "other/two/child", digest: "sha256:two" }])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [
    { plugin: built, version: "1.0.0", digest: "sha256:one" }, { plugin: other, version: "1.0.0", digest: "sha256:two" },
  ], failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    assert.match(p.container.textContent ?? "", /nested.*One:error/u)
    assert.equal(f.place("acme/one/inner").count(), 1)
  } finally { await p.close() }
  assert.equal(f.place("acme/one/inner").count(), 0)
})


test("memo objects require a callable default wrapper under the built-in view contract", async () => {
  const f = fixture()
  const time = clock()
  const Memo = memo(() => "memo content")
  const built = plugin({ raw: async () => ({ default: Memo }),
    wrapped: async () => ({ default: () => createElement(Memo) }) })
  f.place("app/main/tabs").write([item("raw"), item("wrapped")])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [
    { plugin: built, version: "1.0.0", digest: "sha256:one" },
  ], failure: Failure }, createElement(Place, { point, input: {} }))
  try { assert.match(p.container.textContent ?? "", /One:no-view.*memo content/u) }
  finally { await p.close() }
})


test("arbitrary special resolution stays lazy and preserves application getter behavior", async () => {
  const f = fixture()
  const time = clock()
  const names: string[] = []
  let reads = 0
  const Custom = () => createElement("span", null, "custom")
  class Parent {
    get custom() { reads++; return Custom }
  }
  class Child extends Parent {}
  const owner = new Child()
  const Named = component({ ...components.text, kind: "acme/custom" })
  const built = plugin({ a: async () => ({ default: () => createElement("div", null,
    createElement(Text, null, "unused"), createElement(Named)) }) })
  f.place("app/main/tabs").write([item("a")])
  const p = await page({ client: f.client, timer: time.timer,
    components: { text: () => createElement("span", null, "standard") },
    special: (name) => { names.push(name); return name === "acme/custom" ? owner.custom : undefined },
    builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure,
  }, createElement(Place, { point, input: {} }))
  try {
    assert.equal(p.container.textContent, "standardcustom")
    assert.ok(names.length > 0)
    assert.ok(names.every(name => name === "acme/custom"), "standard kinds must not invoke special")
    assert.equal(reads, names.length, "each fallback call retains the inherited getter")
  } finally { await p.close() }
})
