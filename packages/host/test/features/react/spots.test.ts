import assert from "node:assert/strict"
import test from "node:test"
import { act, createElement, Fragment, useState } from "react"
import type { Json, Plugin } from "@extension-foundation/core"
import { Spot } from "../../../src/react/index.ts"
import type { ViewItem } from "../../../src/client/contracts.ts"
import { Failure, fixture, item, page, clock } from "./support.ts"

const spotId = "acme/reports/title"
const point = (at: readonly string[]) => ({ link: (_input: Json) => ({ target: spotId }), add: undefined, at })
const builtOf = (id: string, name: string, view: unknown): Plugin => ({
  kind: "plugin", id,
  contributes: [{ kind: "contribution", action: "add", target: "app/main/tabs", name, fields: {}, uses: [], refs: [],
    views: [{ load: async () => ({ default: view }), styles: "shared" as const }] }],
})
const builtIn = (id: string, name: string, view: unknown) =>
  ({...builtOf(id, name, view) } )
const spotItem = (plugin: string, name: string, at: string): ViewItem => ({
  ...item(name, `${plugin}/${name}`), id: `${plugin}/${name}`, contribution: `${plugin}/${name}`,
  plugin, pluginTitle: plugin, fields: { at },
})
const builtList = (...plugins: Plugin[]) => plugins.map((plugin) => ({ plugin, version: "1.0.0", digest: "sha256:one" }))

async function settle(): Promise<void> {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)) })
}

test("a spot without contributions gives exactly its children, no element more", async () => {
  const f = fixture()
  const p = await page({ client: f.client, components: {}, failure: Failure },
    createElement(Spot, { point: point(["before", "after"]), input: {} }, createElement("h2", null, "Title")))
  try {
    assert.equal(p.container.innerHTML, "<h2>Title</h2>")
  } finally { await p.close() }
})

test("before, after and around stand in the order of the place and keep the typed text and focus", async () => {
  const f = fixture(), time = clock()
  const Before = () => createElement("span", { "data-before": "" }, "before")
  const After = () => createElement("span", { "data-after": "" }, "after")
  const around = (name: string) => ({ children }: { readonly children?: unknown }) =>
    createElement("div", { "data-around": name }, children as never)
  const plugins = [builtIn("acme/a", "before", Before), builtIn("acme/b", "after", After),
    builtIn("acme/c", "outer", around("outer")), builtIn("acme/d", "inner", around("inner"))]
  f.place(spotId).write([spotItem("acme/a", "before", "before"), spotItem("acme/b", "after", "after"),
    spotItem("acme/c", "outer", "around"), spotItem("acme/d", "inner", "around")])
  const Input = () => {
    const [value, setValue] = useState("")
    return createElement("input", { value, onInput: (event) => setValue((event.currentTarget as HTMLInputElement).value) })
  }
  const draw = () => createElement(Spot, { point: point(["before", "after", "around"]), input: {} }, createElement(Input))
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: builtList(...plugins), failure: Failure }, draw())
  try {
    await settle()
    const input = p.container.querySelector("input")
    assert.ok(input)
    const outer = p.container.querySelector('[data-around="outer"]')
    const inner = p.container.querySelector('[data-around="inner"]')
    assert.ok(outer && inner)
    assert.ok(outer.contains(inner) && inner.contains(input), "the first around of the place is the outermost")
    assert.ok(p.container.querySelector("[data-before]"))
    assert.ok(p.container.querySelector("[data-after]"))
    assert.ok((p.container.querySelector("[data-before]") as Element).compareDocumentPosition(outer) & window.Node.DOCUMENT_POSITION_FOLLOWING)
    assert.ok(outer.compareDocumentPosition(p.container.querySelector("[data-after]") as Node) & window.Node.DOCUMENT_POSITION_FOLLOWING)
    await act(async () => {
      input.value = "draft"
      input.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
    input.focus()
    // An around plugin comes and goes: the application's element, its text and focus stay.
    await act(async () => f.place(spotId).write([spotItem("acme/b", "after", "after"), spotItem("acme/d", "inner", "around")]))
    await settle()
    assert.equal(p.container.querySelector("input"), input)
    assert.equal(input.value, "draft")
    assert.equal(document.activeElement, input)
    assert.equal(p.container.querySelector('[data-around="outer"]'), null)
    assert.ok(p.container.querySelector('[data-around="inner"]')?.contains(input))
    await act(async () => f.place(spotId).write([spotItem("acme/c", "outer", "around"), spotItem("acme/d", "inner", "around")]))
    await settle()
    assert.equal(p.container.querySelector("input"), input)
    assert.equal(input.value, "draft")
    assert.equal(document.activeElement, input)
    assert.ok(p.container.querySelector('[data-around="outer"]')?.contains(p.container.querySelector('[data-around="inner"]') as Node))
    await act(async () => f.place(spotId).write([]))
    await settle()
    assert.ok(p.container.querySelector("input"), "without contributions the children are still there")
    assert.equal(p.container.querySelector("[data-plugin-spot]"), null, "no spot element remains")
  } finally { await p.close() }
})

test("instead keeps the default until the replacement draws and returns it after a failure", async () => {
  const f = fixture(), time = clock()
  const Replacement = () => createElement("strong", { "data-replacement": "" }, "Replaced")
  const Failing = () => { throw new Error("draw failed") }
  const plugins = [builtIn("acme/a", "replacement", Replacement), builtIn("acme/b", "failing", Failing)]
  f.place(spotId).write([spotItem("acme/a", "replacement", "instead")])
  const draw = () => createElement(Spot, { point: point(["instead"]), input: {} }, createElement("h2", null, "Default"))
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: builtList(...plugins), failure: Failure }, draw())
  try {
    await settle()
    assert.ok(p.container.querySelector("[data-replacement]"))
    assert.equal(p.container.querySelector("h2"), null, "the replaced default is taken out")
    await act(async () => f.place(spotId).write([spotItem("acme/b", "failing", "instead")]))
    await settle()
    assert.equal(p.container.querySelector("[data-replacement]"), null)
    assert.ok(p.container.querySelector("h2"), "after a failure the default returns")
    assert.equal(p.container.querySelector("h2")?.textContent, "Default")
  } finally { await p.close() }
})

test("an around view that does not show its content fails and the default returns", async () => {
  const f = fixture(), time = clock()
  const Forgetful = () => createElement("div", { "data-forgetful": "" }, "no content")
  const plugins = [builtIn("acme/a", "forgetful", Forgetful)]
  f.place(spotId).write([spotItem("acme/a", "forgetful", "around")])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: builtList(...plugins), failure: Failure },
    createElement(Spot, { point: point(["around"]), input: {} }, createElement("h2", null, "Default")))
  try {
    await settle()
    assert.equal(p.container.querySelector("[data-forgetful]"), null, "the failing wrapper is removed")
    assert.ok(p.container.querySelector("h2"), "the application element is back")
  } finally { await p.close() }
})
