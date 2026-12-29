import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { createTypedEdit, type EditIntent, type EditReceipt, type Theme } from "@extension-foundation/core/ui"
import { CallError } from "@extension-foundation/core/run"
import { box, text } from "../../../src/dom/look/layout.ts"
import { status } from "../../../src/dom/look/status.ts"
import { action } from "../../../src/dom/look/action.ts"
import { form } from "../../../src/dom/look/containers.ts"
import { tabs } from "../../../src/dom/look/tabs.ts"
import { field } from "../../../src/dom/look/field.ts"
import { table } from "../../../src/dom/look/table.ts"
import { image } from "../../../src/dom/look/image.ts"
import { createSimpleLook } from "../../../src/dom/look/index.ts"

test("layout keeps children and observes the actual page theme only while shown", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  let value: Theme = { dark: false, direction: "ltr", language: "en", reducedMotion: false }
  const listeners = new Set<() => void>()
  const theme = { read: () => value, watch: (listener: () => void) => {
    listeners.add(listener); return () => { listeners.delete(listener) }
  } }
  const stack = box("stack", theme)
  const child = document.createElement("p")
  stack.content.append(child)
  assert.equal(listeners.size, 0)
  stack.show({ gap: "small", background: { light: "#ffffff", dark: "#111111" }, align: "stretch" })
  assert.equal(stack.element.style.getPropertyValue("--plugin-look-background"), "#ffffff")
  assert.equal(listeners.size, 1)
  value = { ...value, dark: true }
  for (const listener of listeners) listener()
  assert.equal(stack.element.style.getPropertyValue("--plugin-look-background"), "#111111")
  stack.show({ padding: 12, border: "accent" })
  assert.equal(stack.element.firstChild, child)
  assert.equal(stack.element.style.getPropertyValue("--plugin-look-gap"), "")
  assert.equal(stack.element.style.getPropertyValue("--plugin-look-padding"), "12px")
  assert.equal(stack.element.style.getPropertyValue("--plugin-look-border"), "var(--plugin-accent, var(--plugin-look-default-accent))")
  stack.close(); stack.close()
  assert.equal(listeners.size, 0)
  stack.show({})
  assert.equal(listeners.size, 1)
  assert.equal(stack.element.firstChild, child)
  stack.close()
  assert.equal(listeners.size, 0)
  dom.window.close()
})

test("text removes obsolete presentation while retaining its content", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = text(theme)
  component.content.append(document.createTextNode("long text"))
  component.show({ color: "danger", lines: 2, weight: "strong" })
  component.show({ align: "end" })
  assert.equal(component.element.textContent, "long text")
  assert.equal(component.element.style.getPropertyValue("--plugin-look-color"), "")
  assert.equal(component.element.hasAttribute("data-lines"), false)
  assert.equal(component.element.getAttribute("data-align"), "end")
  component.close(); dom.window.close()
})


test("status exposes its label and progress without attaching its content target", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = status(theme)
  document.body.append(component.element)
  component.show({ label: "Loading", progress: 0.5, tone: "danger" })
  const progress = component.element.querySelector("progress")
  assert.ok(progress)
  assert.equal(progress.value, 0.5)
  assert.equal(progress.getAttribute("aria-label"), "Loading")
  assert.equal(component.content.isConnected, false)
  component.show({ label: "Ready" })
  assert.equal(progress.hidden, true)
  component.close(); dom.window.close()
})


test("action and form invoke current callbacks and detach on close", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  let calls = 0
  const button = action(theme)
  button.show({ label: "Save", icon: "check", iconOnly: true, onPress: () => { calls++ } })
  assert.equal(button.element.getAttribute("aria-label"), "Save")
  assert.equal(button.content.isConnected, false)
  button.element.click()
  assert.equal(calls, 1)
  button.close(); button.element.click()
  assert.equal(calls, 1)
  button.show({ label: "Save", busy: true, onPress: () => { calls++ } })
  button.element.click()
  assert.equal(calls, 1)
  button.close()
  const container = form(theme)
  container.show({ submitLabel: "Submit", onSubmit: () => { calls++ } })
  container.element.dispatchEvent(new dom.window.Event("submit", { cancelable: true }))
  assert.equal(calls, 2)
  container.close(); container.element.dispatchEvent(new dom.window.Event("submit", { cancelable: true }))
  assert.equal(calls, 2)
  dom.window.close()
})

test("tabs use keyboard navigation without replacing the focused tab", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = tabs(theme)
  document.body.append(component.element)
  const child = document.createElement("p")
  component.content.append(child)
  let selected = "one"
  const items = [{ id: "one", label: "One" }, { id: "two", label: "Two" }]
  const show = () => component.show({ items, value: selected, onChange: (id: string) => { selected = id } })
  show()
  const buttons = component.element.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  buttons[0]!.focus()
  buttons[0]!.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }))
  assert.equal(selected, "two")
  assert.equal(document.activeElement, buttons[1])
  show()
  assert.equal(component.element.querySelectorAll('[role="tab"]')[1], buttons[1])
  assert.equal(document.activeElement, buttons[1])
  assert.equal(component.content.firstChild, child)
  component.close(); dom.window.close()
})

test("field uses normalized transitions, preserves composition, and rejects changed semantics", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  let themeValue: Theme = { dark: false, direction: "ltr", language: "en", reducedMotion: false }
  const listeners = new Set<() => void>()
  const theme = { read: () => themeValue, watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  const authority = createTypedEdit("")
  const receipts: EditReceipt[] = []
  const component = field(theme)
  const show = (value: string, intent?: EditIntent) => {
    const result = authority.render(value, intent)
    component.show({ type: "text", label: "Name", value: result.value, editTransition: result.transition,
      onChange: (next: string) => { receipts.push(authority.change(next)) } })
  }
  show("")
  const input = component.element.querySelector("input")!
  input.value = "A"; input.dispatchEvent(new dom.window.Event("input"))
  themeValue = { ...themeValue, dark: true }; for (const listener of listeners) listener()
  assert.equal(input.value, "A")
  input.value = "AB"; input.dispatchEvent(new dom.window.Event("input"))
  input.value = "A"; input.dispatchEvent(new dom.window.Event("input"))
  show("old", { kind: "ack", receipt: receipts[1]! })
  assert.equal(input.value, "A")
  input.dispatchEvent(new dom.window.Event("compositionstart"))
  input.value = "composing"; input.dispatchEvent(new dom.window.Event("input"))
  const reset = authority.reset()
  show("reset", { kind: "reset", reset })
  assert.equal(input.value, "composing")
  input.dispatchEvent(new dom.window.Event("compositionend"))
  input.dispatchEvent(new dom.window.Event("input"))
  assert.equal(input.value, "reset")
  assert.equal(receipts.length, 3)
  assert.throws(() => component.show({ type: "number", label: "Name", value: 1, onChange: () => {} }),
    (error: unknown) => error instanceof CallError && error.code === "unavailable")
  component.close()
  assert.equal(input.value, "")
  component.show({ type: "number", label: "Amount", value: 1, onChange: () => {} })
  assert.equal(component.element.querySelector("input")?.value, "1")
  component.close(); authority.close(); dom.window.close()
})

test("number retains incomplete text through an undefined synchronous update", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = field(theme)
  let changed: number | undefined = 1
  component.show({ type: "number", label: "Amount", value: 1, onChange: (value: number | undefined) => { changed = value } })
  const input = component.element.querySelector("input")!
  input.value = "1."; input.dispatchEvent(new dom.window.Event("input"))
  assert.equal(changed, undefined)
  component.show({ type: "number", label: "Amount", value: undefined, onChange: (value: number | undefined) => { changed = value } })
  assert.equal(input.value, "1.")
  component.close(); dom.window.close()
})

test("table preserves row buttons and invokes sort and row commands", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = table(theme)
  document.body.append(component.element)
  const selected: string[] = [], sorts: string[] = []
  const props = { label: "Results", columns: [{ id: "name", label: "Name" }], rows: [{ id: "one", cells: { name: "First" } }],
    onSort: (sort: { column: string; direction: "asc" | "desc" }) => { sorts.push(`${sort.column}:${sort.direction}`) },
    onRowPress: (id: string) => { selected.push(id) } }
  component.show(props)
  const rowButton = component.element.querySelector<HTMLButtonElement>("tbody button")!
  rowButton.focus(); rowButton.click()
  component.element.querySelector<HTMLButtonElement>("thead button")!.click()
  assert.deepEqual(selected, ["one"]); assert.deepEqual(sorts, ["name:asc"])
  component.show({ ...props, sort: { column: "name", direction: "asc" } })
  assert.equal(component.element.querySelector("tbody button"), rowButton)
  assert.equal(document.activeElement, rowButton)
  assert.equal(component.element.querySelector("th")?.getAttribute("aria-sort"), "ascending")
  component.close(); rowButton.click()
  assert.deepEqual(selected, ["one"])
  dom.window.close()
})

test("image exposes its alternative without fetching an unapproved source", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = image(theme)
  component.show({ source: "https://example.invalid/image", label: "Diagram", width: 100 })
  assert.equal(component.element.querySelector('[role="img"]')?.getAttribute("aria-label"), "Diagram")
  assert.equal(component.element.textContent, "Diagram")
  assert.equal(component.element.querySelector("img[src]"), null)
  assert.equal(component.content.isConnected, false)
  component.close(); dom.window.close()
})

test("the look recognizes each standard kind and refuses an unknown kind", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const create = createSimpleLook(theme)
  for (const kind of ["stack", "row", "text", "action", "field", "list", "section", "card", "form", "tabs", "table", "image", "status"]) {
    const component = create(kind)
    assert.ok(component.element)
    component.close()
  }
  assert.throws(() => create("unknown"), (error: unknown) => error instanceof CallError && error.code === "unavailable")
  dom.window.close()
})


test("image uses only a page-approved lease and releases it on replacement, failure and close", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const url = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="
  let active = 0, acquired = 0, released = 0
  const component = image(theme, source => {
    if (source !== "fixture://badge") return undefined
    active++; acquired++
    let closed = false
    return { url, close: () => { if (!closed) { closed = true; active--; released++ } } }
  })
  component.show({ source: "fixture://badge", label: "Badge", width: 24, height: 16 })
  const picture = component.element.querySelector("img")!
  assert.equal(picture.getAttribute("src"), url)
  assert.equal(picture.alt, "Badge")
  assert.equal(picture.getAttribute("width"), "24"); assert.equal(picture.getAttribute("height"), "16")
  assert.equal(active, 1)
  component.show({ source: "fixture://badge", label: "Badge" })
  assert.equal(acquired, 1)
  component.show({ source: "https://example.invalid/not-approved", label: "Other" })
  assert.equal(active, 0); assert.equal(released, 1)
  assert.equal(picture.hasAttribute("src"), false)
  assert.equal(component.element.querySelector("img"), null)
  assert.equal(component.element.querySelector('[role="img"]')?.textContent, "Other")
  component.show({ source: "fixture://badge", label: "Badge" })
  assert.equal(active, 1)
  component.element.querySelector("img")!.dispatchEvent(new dom.window.Event("error"))
  assert.equal(active, 0); assert.equal(released, 2)
  assert.equal(component.element.querySelector("img"), null)
  component.close()
  component.show({ source: "fixture://badge", label: "Badge" })
  assert.equal(active, 1)
  component.close(); component.close()
  assert.equal(active, 0); assert.equal(released, 3)
  dom.window.close()
})

test("table accepts own plain cells and rejects inherited or accessor data without invoking getters", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  const theme = { read: (): Theme => ({ dark: false, direction: "ltr", language: "en", reducedMotion: false }), watch: () => () => {} }
  const component = table(theme)
  const cells: Record<string, string | number> = Object.create(null)
  Object.defineProperty(cells, "__proto__", { value: "own value", enumerable: true })
  const columns = [{ id: "toString", label: "Missing" }, { id: "__proto__", label: "Present" }]
  const props = { label: "Safe", columns, rows: [{ id: "one", cells }] }
  component.show(props)
  const rendered = component.element.querySelectorAll("tbody td")
  assert.equal(rendered.item(0)?.firstElementChild?.textContent, "")
  assert.equal(rendered.item(1)?.firstElementChild?.textContent, "own value")
  const before = component.element.textContent
  let invoked = 0
  const ownGetter = Object.defineProperty({}, "toString", { enumerable: true, get: () => { invoked++; return "bad" } })
  const inherited: object = Object.create({ get toString() { invoked++; return "bad" } })
  const hidden = Object.defineProperty({}, "toString", { enumerable: false, value: "bad" })
  const rowGetter = Object.defineProperty({ id: "one" }, "cells", { enumerable: true, get: () => { invoked++; return cells } })
  const rowsGetter = Object.defineProperty({ label: "Bad", columns }, "rows", { enumerable: true, get: () => { invoked++; return [] } })
  const arrayGetter: object[] = []
  Object.defineProperty(arrayGetter, "0", { enumerable: true, get: () => { invoked++; return { id: "one", cells } } })
  const symbolCells = Object.defineProperty({}, Symbol("hidden"), { enumerable: true, value: "bad" })
  const refused = (error: unknown) => error instanceof CallError && error.code === "unavailable" && error.retry === "never"
  for (const invalid of [
    { label: "Bad", columns, rows: [{ id: "one", cells: ownGetter }] },
    { label: "Bad", columns, rows: [{ id: "one", cells: inherited }] },
    { label: "Bad", columns, rows: [{ id: "one", cells: hidden }] },
    { label: "Bad", columns, rows: [rowGetter] },
    { label: "Bad", columns, rows: arrayGetter },
    { label: "Bad", columns, rows: [{ id: "one", cells: symbolCells }] },
    { label: "Bad", columns, rows: [{ id: "one", cells: { toString: Number.NaN } }] },
    rowsGetter,
  ]) {
    assert.throws(() => component.show(invalid), refused)
    assert.equal(component.element.textContent, before)
    assert.equal(invoked, 0)
  }
  component.close(); dom.window.close()
})

test("table does not reread mutable cell data on a theme notification", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document: dom.window.document })
  let value: Theme = { dark: false, direction: "ltr", language: "en", reducedMotion: false }
  const listeners = new Set<() => void>()
  const theme = { read: () => value, watch: (listener: () => void) => {
    listeners.add(listener); return () => { listeners.delete(listener) }
  } }
  const component = table(theme), cells = { name: "Original" }
  const props = { label: "Rows", columns: [{ id: "name", label: "Name" }], rows: [{ id: "one", cells }] }
  component.show(props)
  cells.name = "Changed"
  value = { ...value, dark: true }; for (const listener of listeners) listener()
  assert.equal(component.element.querySelector("tbody td span")?.textContent, "Original")
  component.show(props)
  assert.equal(component.element.querySelector("tbody td span")?.textContent, "Changed")
  component.close(); dom.window.close()
})
