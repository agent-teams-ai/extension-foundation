import assert from "node:assert/strict"
import test from "node:test"
import { act, createElement, Fragment } from "react"
import { Type } from "typebox"
import { definePoint, tab, windowKind } from "@extension-foundation/core"
import { CallError, type ViewContext } from "@extension-foundation/core/run"
import { Place } from "../../../src/react/index.ts"
import { createStyleOwner } from "../../../src/dom/index.ts"
import type { PluginClient, ViewItem } from "../../../src/client/contracts.ts"
import { clock, fixture, Failure, item, page, plugin, point } from "./support.ts"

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

test("a Host question stays above a plugin window opened later and keeps its text and focus", async () => {
  const { openQuestion } = await import("../../../src/dom/windows.ts")
  const f = fixture(), time = clock()
  let handle: WindowHandle | undefined
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if (typeof (ctx.input as { projectId?: unknown }).projectId === "string") { element.textContent = "window content"; return }
        const button = element.ownerDocument.createElement("button")
        button.addEventListener("click", () => { handle = ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } }) })
        element.append(button)
      },
    },
  }
  f.place("app/main/tabs").write([installed("tab", "view.js")])
  f.place("acme/one/window").write([{ ...installed("panel", "panel.js"), fields: { title: "History" } }])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  const question = document.createElement("dialog")
  const input = document.createElement("input")
  question.append(input)
  document.body.append(question)
  let closeQuestion: (() => void) | undefined
  try {
    closeQuestion = openQuestion(question)
    await act(async () => {
      input.value = "typed"
      input.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
    input.focus()
    const button = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(button)
    button.focus()
    trusted(button, "click")
    await settle()
    assert.ok(handle)
    assert.ok(dialogOf(), "the plugin window opened")
    assert.equal(document.body.lastElementChild, question, "the question is above the window")
    assert.equal(input.value, "typed", "the text of the question is kept")
    assert.equal(document.activeElement, input, "the question keeps its focus")
    press(document.activeElement ?? document, "Escape")
    assert.ok(dialogOf(), "Escape on the question does not close a plugin window under it")
    closeQuestion()
    press(document.activeElement ?? document, "Escape")
    assert.equal(dialogOf(), null)
  } finally { closeQuestion?.(); question.remove(); await p.close() }
})

test("page.windows lets the application draw the frame while the Host owns Escape and closing", async () => {
  const f = fixture(), time = clock()
  let handle: WindowHandle | undefined
  const client: PluginClient = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const frames: string[] = []
  const owner = {
    styles: createStyleOwner(), timer: time.timer, trusted: (_event: Event) => true, reportError: (_error: unknown) => {},
    windows: { window: ({ title, content, close }: { readonly title: string; readonly content: HTMLElement; readonly close: () => void }) => {
      frames.push(title)
      const frame = document.createElement("section")
      frame.setAttribute("data-app-frame", title)
      const shut = document.createElement("button")
      shut.setAttribute("data-app-close", "")
      shut.addEventListener("click", () => { close() })
      frame.append(content, shut)
      return frame
    } },
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, ctx: ViewContext): void | (() => void) => {
        if (typeof (ctx.input as { projectId?: unknown }).projectId === "string") { element.textContent = "framed content"; return }
        const button = element.ownerDocument.createElement("button")
        button.addEventListener("click", () => { handle = ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } }) })
        element.append(button)
      },
    },
  }
  f.place("app/main/tabs").write([installed("tab", "view.js")])
  f.place("acme/one/window").write([{ ...installed("panel", "panel.js"), fields: { title: "History" } }])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const button = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(button)
    button.focus()
    trusted(button, "click")
    await settle()
    assert.deepEqual(frames, ["acme/one/window"])
    const frame = document.querySelector('[data-app-frame="acme/one/window"]')
    assert.ok(frame, "the application frame is drawn")
    assert.match(frame.textContent ?? "", /framed content/u)
    press(document.activeElement ?? document, "Escape")
    await Promise.resolve()
    assert.equal(document.querySelector('[data-app-frame="acme/one/window"]'), null, "Escape closes the top window")
    assert.equal(document.activeElement, button, "focus returns to the opener")
    // The frame's own close callback closes through the Host too.
    trusted(button, "click")
    await settle()
    const shut = document.querySelector<HTMLButtonElement>("[data-app-close]")
    assert.ok(shut)
    trusted(shut, "click")
    assert.equal(document.querySelector('[data-app-frame]'), null)
    assert.ok(handle)
  } finally { await p.close() }
})

test("a built-in React view opens a window through ctx.ui.open and the place is drawn in the layer", async () => {
  const f = fixture(), time = clock()
  const built = plugin({
    tab: async () => ({ default: ({ ctx }: { readonly ctx: ViewContext }) => {
      return createElement("button", { "data-builtin-opener": "",
        onClick: () => { ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P8" } }) } }, "Open")
    } }),
    panel: async () => ({ default: ({ ctx }: { readonly ctx: ViewContext }) =>
      createElement("strong", { "data-builtin-window": "" }, `inside ${String((ctx.input as { projectId: string }).projectId)}`) }),
  })
  f.place("app/main/tabs").write([{ ...item("tab"), views: [{ web: "view.js", styles: "shared" as const, html: false }] }])
  f.place("acme/one/window").write([{ ...item("panel"), fields: { title: "History" } }])
  const p = await page({ client: f.client, components: {}, timer: time.timer,
    builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }],
    page: { styles: createStyleOwner(), reportError: () => {}, trusted: () => true },
    failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const opener = p.container.querySelector<HTMLElement>("[data-builtin-opener]")
    assert.ok(opener, "the built-in view drew its button")
    opener.focus()
    await act(async () => { trusted(opener, "click") })
    await settle()
    const shown = document.querySelector("[data-plugin-window]")
    assert.ok(shown, "the window element is drawn")
    assert.match(shown.textContent ?? "", /inside P8/u)
    await act(async () => { press(document.activeElement ?? document, "Escape") })
    assert.equal(document.querySelector("[data-plugin-window]"), null, "Escape closes the built-in view's window")
    assert.equal(document.activeElement, opener, "focus returns to the built-in opener")
  } finally { await p.close() }
})

test("a window follows its opening view through revoke, regrant and close on the same owner", async () => {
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
          element.textContent = `window content ${String((ctx.input as { projectId: string }).projectId)}`
          return () => { events.push("window-item") }
        }
        const button = element.ownerDocument.createElement("button")
        button.textContent = "Open history"
        button.addEventListener("click", () => { handles.push(ctx.ui.open(windowPlace, { as: "window", input: { projectId: "P7" } })) })
        element.append(button)
        return () => { events.push("opener") }
      },
    },
  }
  const source = (reference: string) => [{ ...installed("tab", "view.js"), from: { reference } }]
  f.place("app/main/tabs").write(source("grant-1"))
  f.place("acme/one/window").write([{ ...installed("panel", "panel.js"), fields: { title: "History" } }])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  await settle()
  try {
    const first = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(first)
    first.focus()
    trusted(first, "click")
    await settle()
    assert.ok(dialogOf())
    assert.equal(handles.length, 1)
    const opened = handles[0]!
    let revoked = false
    void opened.closed.then(() => { revoked = true })

    // Revoke: the Host replaces the source reference and forgets the old one, so the opening view is retired.
    await act(async () => { f.place("app/main/tabs").write(source("grant-2")) })
    await settle()
    assert.equal(dialogOf(), null, "the window closes with the view that opened it")
    assert.equal(revoked, true)
    assert.equal(events.filter(entry => entry === "window-item").length, 1, "the window contribution was disposed once")
    opened.close()
    await settle()
    assert.equal(dialogOf(), null, "the revoked handle cannot close a window of the regranted owner")
    assert.equal(handles.length, 1)

    // Regrant: a fresh action on the regranted source opens a fresh window of the same owner.
    const second = p.container.querySelector<HTMLButtonElement>("button")
    assert.ok(second)
    second.focus()
    trusted(second, "click")
    await settle()
    assert.ok(dialogOf(), "the regranted source opens its window")
    assert.equal(handles.length, 2)
    assert.notEqual(handles[1], opened)
    assert.match(dialogOf()?.textContent ?? "", /window content P7/u)

    // Close: the fresh handle closes its own window and returns focus to the regranted opener.
    handles[1]!.close()
    await settle()
    assert.equal(dialogOf(), null)
    assert.equal(document.activeElement, second, "focus returns to the opener of the same owner")
    assert.equal(events.filter(entry => entry === "window-item").length, 2)
  } finally { await p.close() }
  assert.ok(f.attachments.every(attachment => attachment.closed === 1))
})
