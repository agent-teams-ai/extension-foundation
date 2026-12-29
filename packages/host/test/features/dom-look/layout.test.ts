import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import type { Theme } from "@extension-foundation/core/ui"
import { box, text } from "../../../src/dom/look/layout.ts"
import { status } from "../../../src/dom/look/status.ts"
import { action } from "../../../src/dom/look/action.ts"
import { form } from "../../../src/dom/look/containers.ts"
import { tabs } from "../../../src/dom/look/tabs.ts"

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
