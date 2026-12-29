import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import type { Theme } from "@extension-foundation/core/ui"
import { box, text } from "../../../src/dom/look/layout.ts"
import { status } from "../../../src/dom/look/status.ts"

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
