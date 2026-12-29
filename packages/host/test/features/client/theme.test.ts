import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { browserTheme } from "../../../src/client/index.ts"

test("page theme observes media and root attributes, deduplicates and closes", async () => {
  const dom = new JSDOM('<!doctype html><html lang="en" dir="ltr"><head></head><body></body></html>')
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, MutationObserver: dom.window.MutationObserver })
  const media = new Map<string, { matches: boolean; listeners: Set<() => void> }>()
  Object.defineProperty(window, "matchMedia", { value: (query: string) => {
    const state = { matches: false, listeners: new Set<() => void>() }
    media.set(query, state)
    return { get matches() { return state.matches }, addEventListener: (_: string, cb: () => void) => state.listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => state.listeners.delete(cb) }
  } })
  let languageListeners = 0
  const add = window.addEventListener, remove = window.removeEventListener
  Object.defineProperty(window, "addEventListener", { value: (type: string, listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions) => {
    if (type === "languagechange") languageListeners++
    Reflect.apply(add, window, [type, listener, options])
  } })
  Object.defineProperty(window, "removeEventListener", { value: (type: string, listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions) => {
    if (type === "languagechange") languageListeners--
    Reflect.apply(remove, window, [type, listener, options])
  } })
  const owned = browserTheme(document, window)
  assert.equal(languageListeners, 1)
  assert.deepEqual(owned.source.read(), { dark: false, direction: "ltr", language: "en", reducedMotion: false })
  let calls = 0
  const off = owned.source.watch(() => { calls++ })
  const next = () => new Promise<void>((resolve) => {
    const stop = owned.source.watch(() => { stop(); resolve() })
  })
  const dark = media.get("(prefers-color-scheme: dark)")!
  let changed = next()
  dark.matches = true
  for (const listener of dark.listeners) listener()
  for (const listener of dark.listeners) listener()
  await changed
  assert.equal(calls, 1)
  assert.equal(owned.source.read().dark, true)
  changed = next()
  document.documentElement.setAttribute("dir", "rtl")
  await changed
  assert.equal(owned.source.read().direction, "rtl")
  assert.equal(calls, 2)
  changed = next()
  document.documentElement.setAttribute("lang", "fr")
  await changed
  assert.equal(owned.source.read().language, "fr")
  const motion = media.get("(prefers-reduced-motion: reduce)")!
  changed = next()
  motion.matches = true
  for (const listener of motion.listeners) listener()
  await changed
  assert.equal(owned.source.read().reducedMotion, true)
  assert.equal(calls, 4)
  changed = next()
  document.documentElement.removeAttribute("lang")
  await changed
  assert.equal(owned.source.read().language, window.navigator.language)
  changed = next()
  Object.defineProperty(window.navigator, "language", { configurable: true, value: "ja" })
  window.dispatchEvent(new window.Event("languagechange"))
  await changed
  assert.equal(owned.source.read().language, "ja")
  off(); owned.close(); owned.close()
  assert.equal(dark.listeners.size, 0)
  assert.equal(languageListeners, 0)
  assert.equal(media.get("(prefers-reduced-motion: reduce)")!.listeners.size, 0)
  assert.throws(() => owned.source.read(), /closed/)
  dom.window.close()
})


test("failed later acquisition releases the observer and earlier media listeners", () => {
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>")
  let disconnected = 0
  class Observer {
    observe() {}
    disconnect() { disconnected++ }
  }
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, MutationObserver: Observer })
  const dark = new Set<() => void>(), motion = new Set<() => void>()
  Object.defineProperty(window, "matchMedia", { value: (query: string) => {
    const handlers = query.includes("color-scheme") ? dark : motion
    return { matches: false, addEventListener: (_: string, cb: () => void) => {
      handlers.add(cb)
      if (handlers === motion) throw new Error("motion registration failed")
    }, removeEventListener: (_: string, cb: () => void) => { handlers.delete(cb) } }
  } })
  assert.throws(() => browserTheme(document, window), /motion registration failed/)
  assert.equal(disconnected, 1)
  assert.equal(dark.size, 0)
  assert.equal(motion.size, 0)
  dom.window.close()
})
