import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { checkBlocks } from "../../../src/dom/testing/index.ts"

// This verifies diagnostic routing, not trusted browser keyboard behavior.
test("reports missing table name and keyboard handling rather than treating them as success", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document, Document: dom.window.Document, Node: dom.window.Node,
    HTMLInputElement: dom.window.HTMLInputElement, HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement, getComputedStyle: dom.window.getComputedStyle.bind(dom.window) })
  const result = await checkBlocks(kind => {
    if (kind !== "table") return undefined
    const element = document.createElement("div"), table = document.createElement("table")
    const body = document.createElement("tbody"), row = document.createElement("tr"), cell = document.createElement("td")
    const button = document.createElement("button"); button.textContent = "row"
    cell.append(button); row.append(cell); body.append(row); table.append(body); element.append(table)
    return { element, content: document.createElement("span"), show: () => {}, close: () => {} }
  }, async () => {})
  assert.ok(result.some(item => item.kind === "table" && item.check === "name" && item.problem.includes("table itself")))
  assert.ok(result.some(item => item.kind === "table" && item.check === "keyboard"))
  assert.equal(result.filter(item => item.check === "simple-look").length, 12)
  dom.window.close()
})

test("distinguishes a reopened section from a connected but inactive one", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document, Document: dom.window.Document, Node: dom.window.Node,
    HTMLInputElement: dom.window.HTMLInputElement, HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement, getComputedStyle: dom.window.getComputedStyle.bind(dom.window) })
  const run = (reopens: boolean) => checkBlocks(kind => {
    if (kind !== "section") return undefined
    const element = document.createElement("section"), title = document.createElement("h3"), content = document.createElement("div")
    element.append(title, content)
    let closed = false
    return { element, content, show: (props: object) => {
      if (!closed || reopens) title.textContent = (props as { title: string }).title
    }, close: () => { closed = true } }
  }, async () => {})
  const good = await run(true), broken = await run(false)
  assert.equal(good.some(item => item.kind === "section" && item.check === "reopen"), false)
  assert.ok(broken.some(item => item.kind === "section" && item.check === "reopen"))
  dom.window.close()
})
