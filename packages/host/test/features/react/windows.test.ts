import assert from "node:assert/strict"
import test from "node:test"
import { act, createElement, Fragment } from "react"
import { Type } from "typebox"
import { definePoint, tab, windowKind } from "@extension-foundation/core"
import { CallError, type ViewContext } from "@extension-foundation/core/run"
import { Place } from "../../../src/react/index.ts"
import { createStyleOwner } from "../../../src/dom/index.ts"
import type { PluginClient, ViewItem } from "../../../src/client/contracts.ts"
import { clock, fixture, Failure, item, page, point } from "./support.ts"

const windowPlace = definePoint("acme/one/window", { kind: windowKind, input: Type.Object({ projectId: Type.String() }) })
const foreignPlace = definePoint("other/two/window", { kind: windowKind, input: Type.Object({ projectId: Type.String() }) })
const panelPlace = definePoint("acme/one/panel", { kind: tab, input: Type.Object({ projectId: Type.String() }) })

type WindowHandle = { readonly close: () => void; readonly closed: Promise<void> }
const installed = (name: string, web: string): ViewItem => ({ ...item(name), digest: `sha256:${"a".repeat(64)}`,
  views: [{ web, styles: "shared" as const, html: false }] })

async function settle(): Promise<void> {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)) })
}
function trusted(target: EventTarget, type: string, init: MouseEventInit = {}): void {
  target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, ...init }))
}
function press(target: EventTarget, key: string): void {
  target.dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, key }))
}
const dialogOf = (selector = "dialog[data-plugin-window]"): HTMLElement | null =>
  document.querySelector<HTMLElement>(selector)

test("an installed view opens its own window place: focus, Escape, returned focus and child fate", async () => {
  const f = fixture(), time = clock()
  const closedViews: string[] = []
  let handle: WindowHandle | undefined
  let failure: unknown
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if (typeof (ctx.input as { projectId?: unknown }).projectId === "string") {
          element.textContent = `window content ${String((ctx.input as { projectId: string }).projectId)}`
          return () => { closedViews.push("window-item") }
        }
        const button = element.ownerDocument.createElement("button")
        button.textContent = "Open history"
        button.addEventListener("click", () => {
          try { handle = ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } }) }
          catch (error) { failure = error }
        })
        element.append(button)
        return () => { closedViews.push("opener") }
      },
    },
  }
  f.place("app/main/tabs").write([installed("tab", "view.js")])
  f.place("acme/one/window").write([{ ...installed("panel", "panel.js"), fields: { title: "History" } }])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const button = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(button, "the installed opener is drawn")
    button.focus()
    trusted(button, "click")
    await settle()
    assert.equal(failure, undefined)
    const dialog = dialogOf()
    assert.ok(dialog, "the window element is drawn")
    assert.equal(dialog.getAttribute("aria-label"), "acme/one/window")
    assert.match(dialog.textContent ?? "", /window content P7/u)
    assert.equal(document.activeElement, dialog, "focus moved into the window")
    assert.ok(handle)
    let settled = false
    void handle.closed.then(() => { settled = true })
    press(document.activeElement ?? document, "Escape")
    await Promise.resolve()
    assert.equal(dialogOf(), null)
    assert.equal(settled, true)
    assert.equal(document.activeElement, button, "focus returned to the opener")
    assert.ok(closedViews.includes("window-item"), "the window contribution was disposed")
    assert.equal(dialog?.isConnected, false)
    // The opener view's own close closes any window it still owns.
    trusted(button, "click")
    assert.ok(dialogOf())
    await p.close()
    assert.equal(dialogOf(), null)
    assert.equal(closedViews.at(-1), "opener")
  } finally { if (document) { await Promise.resolve() } }
  assert.ok(f.attachments.every(attachment => attachment.closed === 1))
})

test("open without a delivered user action, from a timer, a sibling or an invalidated source is refused", async () => {
  const f = fixture(), time = clock()
  let openerCtx: ViewContext | undefined
  let siblingCtx: ViewContext | undefined
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if ((ctx.input as { sibling?: boolean }).sibling === true) { siblingCtx = ctx; return }
        openerCtx = ctx
        element.append(element.ownerDocument.createElement("button"))
      },
    },
  }
  f.place("app/main/tabs").write([
    { ...installed("sibling", "view.js"), id: "acme/one/sibling", contribution: "acme/one/sibling" },
    { ...installed("windowed", "view.js"), id: "acme/one/windowed", contribution: "acme/one/windowed" },
  ])
  f.place("acme/one/window").write([installed("panel", "panel.js")])
  const p = await page({ client, components: {}, page: owner, failure: Failure },
    createElement(Fragment, null,
      createElement(Place, { point, input: { sibling: true } }),
      createElement(Place, { point, input: {} })))
  await settle()
  const outcome = (run: () => void): { code?: string; detail?: unknown } => {
    try { run(); return {} } catch (error) {
      return error instanceof CallError ? { code: error.code, ...(error.detail === undefined ? {} : { detail: error.detail }) } : { code: String(error) }
    }
  }
  try {
    const ctx = openerCtx
    assert.ok(ctx)
    assert.deepEqual(outcome(() => ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } })),
      { code: "denied", detail: { reason: "no-user-action" } })
    const openerButton = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(openerButton)
    openerButton.focus()
    let fromTimer: unknown
    openerButton.addEventListener("click", () => {
      setTimeout(() => { fromTimer = outcome(() => ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } })) }, 0)
    })
    trusted(openerButton, "click")
    await new Promise(resolve => setTimeout(resolve, 5))
    assert.deepEqual(fromTimer, { code: "denied", detail: { reason: "no-user-action" } }, "a timer scheduled by the action cannot open")
    const sibling = siblingCtx
    assert.ok(sibling)
    let siblingOutcome: unknown
    let foreign: unknown, wrongKind: unknown
    openerButton.addEventListener("click", () => {
      siblingOutcome = outcome(() => sibling.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } }))
      foreign = outcome(() => ctx.ui.open(foreignPlace, { as: "window", input: { projectId: "P7" } }))
      wrongKind = outcome(() => ctx.ui.open(panelPlace, { as: "window", input: { projectId: "P7" } }))
    })
    trusted(openerButton, "click")
    assert.deepEqual(siblingOutcome, { code: "denied", detail: { reason: "no-user-action" } }, "a click delivered to this view cannot open for a sibling")
    assert.deepEqual(foreign, { code: "denied" }, "a place of another plugin is refused")
    assert.deepEqual(wrongKind, { code: "denied" }, "a place that is not of the window kind is refused")
  } finally { await p.close() }
  assert.deepEqual(outcome(() => openerCtx!.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } })), { code: "unavailable" })
})

test("five windows per plugin, the sixth is limited; closing closes its windows", async () => {
  const f = fixture(), time = clock()
  const events: string[] = []
  const handles: WindowHandle[] = []
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if (typeof (ctx.input as { projectId?: unknown }).projectId === "string") {
          element.textContent = "item"
          return () => { events.push(`item:${(ctx.input as { projectId: string }).projectId}`) }
        }
        const button = element.ownerDocument.createElement("button")
        button.addEventListener("click", () => {
          try { handles.push(ctx.ui.open(windowPlace, { as: "window", input: { projectId: `P${handles.length + 1}` } })) }
          catch (error) { events.push(error instanceof CallError ? error.code : String(error)) }
        })
        element.append(button)
        return () => { events.push("opener") }
      },
    },
  }
  f.place("app/main/tabs").write([installed("tab", "view.js")])
  f.place("acme/one/window").write([installed("panel", "panel.js")])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const button = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(button)
    button.focus()
    for (let index = 0; index < 6; index++) { trusted(button, "click") }
    await settle()
    assert.equal(handles.length, 5)
    assert.equal(document.querySelectorAll("dialog[data-plugin-window]").length, 5)
    assert.deepEqual(events.filter(entry => entry === "limited"), ["limited"])
    press(document.activeElement ?? document, "Escape")
    assert.equal(document.querySelectorAll("dialog[data-plugin-window]").length, 4, "Escape closes only the top window")
    events.length = 0
    await p.close()
    assert.equal(document.querySelectorAll("dialog[data-plugin-window]").length, 0, "closing the view closes every window it opened")
    assert.equal(events.at(-1), "opener", "the opener view settles after its window children")
  } finally { /* closed above */ }
  assert.ok(f.attachments.every(attachment => attachment.closed === 1))
})

test("a menu opens as an auto popover and closes through its handle", async () => {
  const f = fixture(), time = clock()
  let handle: WindowHandle | undefined
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if (typeof (ctx.input as { projectId?: unknown }).projectId === "string") { element.textContent = "menu item"; return }
        const button = element.ownerDocument.createElement("button")
        button.addEventListener("click", () => { handle = ctx.ui.open(windowPlace, { as: "menu", input: { projectId: "P7" }, near: button }) })
        element.append(button)
      },
    },
  }
  f.place("app/main/tabs").write([installed("tab", "view.js")])
  f.place("acme/one/window").write([installed("panel", "panel.js")])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const button = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(button)
    button.focus()
    trusted(button, "click")
    await settle()
    const menu = dialogOf('[data-plugin-window-kind="menu"]')
    assert.ok(menu)
    assert.equal(menu.getAttribute("popover"), "auto")
    assert.match(menu.textContent ?? "", /menu item/u)
    handle?.close()
    assert.equal(dialogOf('[data-plugin-window-kind="menu"]'), null)
    assert.equal(document.activeElement, button)
  } finally { await p.close() }
})
