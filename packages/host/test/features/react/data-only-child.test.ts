import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { mountDataOnlyChild } from "../../../src/dom/testing/index.ts"
import { createStyleOwner } from "../../../src/dom/styles.ts"
import type { ViewItem } from "../../../src/client/contracts.ts"

const presentation = (): Omit<ViewItem, "from"> => ({
  id: "carol/rules/risk", contribution: "carol/rules/risk", plugin: "carol/rules", version: "1.0.0",
  digest: `sha256:${"a".repeat(64)}`, pluginTitle: "Rules", fields: { title: "Risk" }, uses: [],
  views: [{ web: "view.js", styles: "own", html: false }],
})

test("data-only W1 rejects capability-bearing items and never publishes a held stale mount", { timeout: 10000 }, async () => {
  const document = new JSDOM("<!doctype html><body><main></main></body>").window.document
  const element = document.querySelector("main")!
  const started = Promise.withResolvers<void>(), release = Promise.withResolvers<void>(), disposed = Promise.withResolvers<void>()
  const signal = new AbortController()
  let current = true, calls = 0
  const page = { styles: createStyleOwner(), reportError: () => {}, theme: {
    read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {},
  }, fixture: { allows: () => true, reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
    load: async () => async (target: HTMLElement) => { calls += 1; started.resolve(); await release.promise; target.textContent = "late"; return () => { disposed.resolve() } },
  } }
  const options = { presentation: presentation(), input: { entryId: "one" }, element, page, signal: signal.signal, current: () => current,
    read: async () => new Uint8Array([1]), failed: () => {} }
  assert.throws(() => mountDataOnlyChild({ ...options, presentation: { ...options.presentation, uses: ["app/test/read"] } }))
  assert.throws(() => mountDataOnlyChild({ ...options, presentation: Object.assign({}, options.presentation, { from: { reference: "host-reference" } }) }))
  assert.equal(calls, 0)
  const mounted = mountDataOnlyChild(options)
  try {
    await started.promise
    const shadow = element.querySelector("[data-plugin-view]")?.shadowRoot
    assert.ok(shadow)
    current = false
    signal.abort()
    release.resolve()
    await disposed.promise
    assert.equal(element.querySelector("[data-plugin-view]"), null)
    assert.equal(shadow.textContent?.includes("late"), false)
    assert.equal(calls, 1)
  } finally { release.resolve(); mounted.close() }
})

test("data-only W1 retains a real React root and prefers loadFile", { timeout: 10000 }, async () => {
  const dom = new JSDOM("<!doctype html><body><main></main></body>")
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createElement, act } = await import("react")
  const { createRoot } = await import("react-dom/client")
  const element = document.querySelector("main")!
  const ready = Promise.withResolvers<void>()
  const published = Promise.withResolvers<void>()
  void ready.promise.catch(() => {})
  void published.promise.catch(() => {})
  let shadow: ShadowRoot | null = null
  const observer = new dom.window.MutationObserver(() => { if (shadow?.textContent === "first") { published.resolve() } })
  const signal = new AbortController()
  let fileLoads = 0, byteLoads = 0, disposed = 0
  let update: (() => Promise<void>) | undefined
  const fail = (error: unknown) => { ready.reject(error); published.reject(error) }
  const page = { styles: createStyleOwner(), reportError: fail, theme: {
    read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {},
  }, fixture: { allows: () => true, reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
    load: async () => { byteLoads += 1; throw new Error("wrong loader") },
    loadFile: async () => { console.log("phase:loadFile"); fileLoads += 1; return async (target: HTMLElement) => { console.log("phase:mount")
      const root = createRoot(target)
      await act(async () => { root.render(createElement("span", null, "first")) })
      console.log("phase:first-render")
      update = async () => { await act(async () => { root.render(createElement("span", null, "second")) }) }
      ready.resolve()
      return () => { disposed += 1; root.unmount() }
    } },
  } } as unknown as import("../../../src/dom/index.ts").PageSetup
  const mounted = mountDataOnlyChild({ presentation: presentation(), input: {}, element, page, signal: signal.signal, current: () => true,
    read: async () => new Uint8Array([1]), failed: (reason) => { fail(new Error(reason)) } })
  try {
    shadow = element.querySelector("[data-plugin-view]")?.shadowRoot ?? null
    assert.ok(shadow)
    observer.observe(shadow, { childList: true, characterData: true, subtree: true })
    if (shadow.textContent === "first") { published.resolve() }
    await ready.promise
    console.log("phase:ready")
    await published.promise
    console.log("phase:published")
    assert.equal(shadow.textContent, "first")
    assert.equal(byteLoads, 0)
    assert.equal(fileLoads, 1)
    assert.ok(update)
    await update()
    assert.equal(shadow.textContent, "second")
    await act(async () => { mounted.close() })
    assert.equal(disposed, 1)
    assert.equal(element.querySelector("[data-plugin-view]"), null)
    assert.equal(shadow.textContent, "")
  } finally { observer.disconnect(); mounted.close(); dom.window.close() }
})
