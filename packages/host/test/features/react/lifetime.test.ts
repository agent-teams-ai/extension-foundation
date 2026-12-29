import assert from "node:assert/strict"
import test from "node:test"
import { act, createContext, createElement, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import { createTypedEdit, useValue } from "@extension-foundation/core/ui/react"
import type { ViewContext } from "@extension-foundation/core/run"
import type { DrawnComponent, EditReceipt, EditRender, ThemeSource, ViewHost } from "@extension-foundation/core/ui"
import { Place, type NativeFieldProps, type ShownItem } from "../../../src/react/index.ts"
import { createStyleOwner, type KitMount } from "../../../src/dom/index.ts"
import type { ViewItem } from "../../../src/client/contracts.ts"
import { clock, deferred, Failure, fixture, item, page, plugin, point } from "./support.ts"

// These cases fail if a rerender or an unrelated snapshot replaces the attachment,
// if a hidden item loads code, or if StrictMode cleanup owns its successor.
test("only displayed elements load; equal input and unrelated changes retain typed text and focus", async () => {
  const f = fixture()
  const time = clock()
  const loaded: string[] = []
  const Editor = () => {
    const [value, setValue] = useState("")
    return createElement("input", { value, onInput: (event) => setValue(event.currentTarget.value) })
  }
  const built = plugin({ a: async () => { loaded.push("a"); return { default: Editor } },
    b: async () => { loaded.push("b"); return { default: () => "B" } },
    c: async () => { loaded.push("c"); return { default: () => "C" } } })
  f.place("app/main/tabs").write([item("a"), item("b"), item("c")])
  const draw = () => createElement(Place, { point, input: { nested: { a: 1, b: 2 } },
    children: (items: readonly ShownItem[]) => items.slice(0, 2).map(({ element }) => element) })
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure }, draw())
  try {
    assert.deepEqual(loaded, ["a", "b"])
    const input = p.container.querySelector("input")
    assert.ok(input)
    await act(async () => {
      input.value = "draft"
      input.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
    input.focus()
    input.setSelectionRange(2, 3)
    for (let n = 0; n < 100; n++) await p.render(draw())
    await act(async () => f.place("app/main/tabs").write([item("b"), item("a"), { ...item("c"), hidden: true }]))
    assert.equal(p.container.querySelector("input"), input)
    assert.equal(input.value, "draft")
    assert.equal(document.activeElement, input)
    assert.equal(input.selectionStart, 2)
    assert.equal(f.attachments.length, 2)
    assert.equal(time.count(), 0)
  } finally { await p.close() }
  assert.ok(f.attachments.every(({ closed }) => closed === 1))
  assert.equal(f.place("app/main/tabs").count(), 0)
  assert.equal(f.closedClient(), 0)
})

test("StrictMode delayed first load and same-version reinstall never retain a closed context", async () => {
  const f = fixture()
  const time = clock()
  const file = deferred<{ default: (props: { ctx: ViewContext }) => string }>()
  const built = plugin({ a: () => file.promise })
  f.place("app/main/tabs").write([item("a", "old")])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure },
    createElement(Place, { point, input: {} }), true)
  try {
    assert.ok(f.attachments.length >= 2)
    assert.equal(f.attachments.filter(({ closed }) => closed === 0).length, 1)
    await act(async () => f.place("app/main/tabs").write([item("a", "fresh")]))
    assert.ok(f.attachments.filter(({ reference }) => reference === "old").every(({ closed }) => closed === 1))
    await act(async () => file.resolve({ default: ({ ctx }) => {
      useValue(ctx.state({ id: "acme/one/value", initial: 0 }))
      return "fresh view"
    } }))
    assert.equal(f.attachments.reduce((sum, value) => sum + value.subscriptions.size, 0), 1)
    assert.equal(p.container.textContent, "fresh view")
    assert.equal(f.attachments.filter(({ closed }) => closed === 0).length, 1)
  } finally { await p.close() }
  assert.ok(f.attachments.every(({ closed }) => closed === 1))
  assert.equal(time.count(), 0)
  assert.equal(f.attachments.reduce((sum, value) => sum + value.subscriptions.size, 0), 0)
})

test("changing settings or canonical input replaces only the affected attachment", async () => {
  const f = fixture()
  const time = clock()
  const built = plugin({ a: async () => ({ default: () => "A" }), b: async () => ({ default: () => "B" }) })
  f.place("app/main/tabs").write([item("a"), item("b")])
  const draw = (input: { a: number; b: number }) => createElement(Place, { point, input })
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure }, draw({ a: 1, b: 2 }))
  try {
    await p.render(draw({ b: 2, a: 1 }))
    assert.equal(f.attachments.length, 2)
    await act(async () => f.place("app/main/tabs").write([{ ...item("a"), settings: { mode: "new" } }, item("b")]))
    assert.equal(f.attachments.length, 3)
    assert.equal(f.attachments.filter(({ reference, closed }) => reference === "b" && closed === 0).length, 1)
    await p.render(draw({ a: 2, b: 2 }))
    assert.equal(f.attachments.length, 5)
  } finally { await p.close() }
  assert.ok(f.attachments.every(({ closed }) => closed === 1))
})

// V2 keeps the original place item ID while the current renderer's full manifest
// contribution ID and plugin change. Matching the short name or item.id is wrong.
test("full renderer contribution ID follows sibling replacement while another editor stays mounted", async () => {
  const f = fixture()
  const time = clock()
  const loads: string[] = []
  const Editor = () => createElement("input", { defaultValue: "draft" })
  const built = plugin({ editor: async () => ({ default: Editor }),
    tab: async () => { loads.push("original"); return { default: () => "original tab" } } })
  const replacement = { ...plugin({ tab: async () => {
    loads.push("replacement"); return { default: () => "replacement tab" }
  } }), id: "other/two" }
  const original = { ...item("tab", "original-source"), id: "app/main/stable-item" }
  f.place("app/main/tabs").write([item("editor"), original])
  const p = await page({ client: f.client, components: {}, timer: time.timer, builtIn: [
    { plugin: built, version: "1.0.0", digest: "sha256:one" },
    { plugin: replacement, version: "1.0.0", digest: "sha256:two" },
  ], failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    assert.equal(original.contribution, "acme/one/tab")
    assert.match(p.container.textContent ?? "", /original tab/u)
    const editor = p.container.querySelector("input")
    assert.ok(editor)
    editor.focus()
    editor.setSelectionRange(1, 3)
    await act(async () => f.place("app/main/tabs").write([item("editor"), {
      ...original, plugin: "other/two", contribution: "other/two/tab", digest: "sha256:two",
      from: { reference: "replacement-source" },
    }]))
    assert.match(p.container.textContent ?? "", /replacement tab/u)
    assert.doesNotMatch(p.container.textContent ?? "", /original tab|no-view/u)
    assert.deepEqual(loads, ["original", "replacement"])
    assert.equal(p.container.querySelector("input"), editor)
    assert.equal(document.activeElement, editor)
    assert.equal(editor.selectionStart, 1)
    assert.equal(f.attachments.find(({ reference }) => reference === "original-source")?.closed, 1)
    assert.equal(f.attachments.filter(({ reference }) => reference === "editor").length, 1)
  } finally { await p.close() }
  assert.ok(f.attachments.every(({ closed }) => closed === 1))
})

test("built-in view borrows the supplied theme across StrictMode attachment cleanup", async () => {
  const f = fixture()
  let value = { dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }
  const listeners = new Set<() => void>()
  const theme = { read: () => value,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  const built = plugin({ a: async () => ({ default: ({ ctx }: { ctx: ViewContext }) => useValue(ctx.ui.theme)?.dark ? "dark" : "light" }) })
  f.place("app/main/tabs").write([item("a")])
  const p = await page({ client: f.client, components: {}, theme, builtIn: [{ plugin: built, version: "1.0.0", digest: "sha256:one" }], failure: Failure },
    createElement(Place, { point, input: {} }), true)
  try {
    assert.equal(p.container.textContent, "light")
    assert.equal(listeners.size, 1)
    await act(async () => { value = { ...value, dark: true }; for (const listener of listeners) listener() })
    assert.equal(p.container.textContent, "dark")
  } finally { await p.close() }
  assert.equal(listeners.size, 0)
  assert.equal(theme.read().dark, true)
})

test("installed fixture borrows one page owner, updates through W1 and ignores a late mount", async () => {
  const f = fixture(), time = clock()
  const late = deferred<() => void>(), started = deferred<void>()
  const seen: { readonly input: unknown; readonly theme: ThemeSource }[] = []
  const changed: unknown[] = [], listeners = new Set<() => void>()
  let lateClosed = 0, currentClosed = 0, retained = 0
  let value = { dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }
  const theme = { read: () => value,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  const client = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: createStyleOwner(), timer: time.timer, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => { retained++ } }),
      load: async () => (element: HTMLElement, ctx: ViewContext) => {
        seen.push({ input: ctx.input, theme: ctx.ui.theme })
        ctx.ui.theme.watch(() => { changed.push(ctx.input) })
        element.textContent = JSON.stringify(ctx.input)
        if (seen.length === 1) { started.resolve(); return late.promise }
        return () => { currentClosed++ }
      },
    },
  }
  const installed = { ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
    views: [{ web: "view.js", styles: "own" as const, html: false }] }
  f.place("app/main/tabs").write([installed])
  const p = await page({ client, components: {}, theme, page: owner, failure: Failure }, createElement(Place, { point, input: { n: 1 } }))
  try {
    await started.promise
    await p.render(createElement(Place, { point, input: { n: 2 } }))
    assert.deepEqual(seen.map(value => value.input), [{ n: 1 }, { n: 2 }])
    // Each view receives a scoped facade of the page-owned source, not the source object itself.
    assert.equal(listeners.size, 1)
    assert.throws(() => seen[0]?.theme.read(), { code: "unavailable" })
    assert.deepEqual(seen[1]?.theme.read(), value)
    value = { ...value, dark: true }
    for (const listener of listeners) listener()
    assert.deepEqual(changed, [{ n: 2 }])
    assert.deepEqual(seen[1]?.theme.read(), value)
    assert.equal(f.attachments.length, 2)
    assert.equal(f.attachments[0]?.closed, 1)
    assert.equal(f.attachments[1]?.closed, 0)
    await act(async () => { late.resolve(() => { lateClosed++ }); await late.promise })
    assert.equal(lateClosed, 1)
    assert.equal(f.attachments[1]?.closed, 0)
    await act(async () => f.place("app/main/tabs").write([]))
    assert.equal(f.attachments[1]?.closed, 1)
    assert.equal(currentClosed, 1)
    assert.equal(retained, 2)
  } finally { await p.close() }
  assert.equal(listeners.size, 0)
  assert.throws(() => seen[1]?.theme.read(), { code: "unavailable" })
  assert.equal(currentClosed, 1)
})

test("installed file-URL caller uses the selected source and never rereads its web file", async () => {
  for (const delayed of [false, true]) {
    const f = fixture(), time = clock(), entered = deferred<void>(), pending = deferred<KitMount>()
    const calls: { item: ViewItem; view: number; part: string; signal: AbortSignal }[] = []
    const reads: string[] = []
    let retained = 0, mounted = 0, disposed = 0, mountElement: HTMLElement | undefined
    const client = { ...f.client, viewFile: async (_item: ViewItem, _view: number, part: "web" | "style") => {
      reads.push(part); return new TextEncoder().encode("p { color: red }")
    } }
    const owner = {
      styles: { use: () => () => {} }, timer: time.timer, reportError: (_error: unknown) => {},
      fixture: {
        allows: () => true,
        reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => { retained++ } }),
        loadFile: async (current: ViewItem, view: number, part: "web", signal: AbortSignal): Promise<KitMount> => {
          calls.push({ item: current, view, part, signal }); entered.resolve()
          if (delayed) return pending.promise
          return element => { mounted++; mountElement = element; element.textContent = "file view"; return () => { disposed++ } }
        },
      },
    }
    const installed = { ...item("remote", "selected-source"), digest: `sha256:${"a".repeat(64)}`,
      views: [{ web: "skip.js", styles: "frame" as const, html: false },
        { web: "chosen.js", style: "chosen.css", styles: "own" as const, html: false }] }
    f.place("app/main/tabs").write([installed])
    const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
    let closed = false
    try {
      await entered.promise
      assert.deepEqual(reads, ["style"])
      assert.equal(calls.length, 1)
      assert.equal(calls[0]?.item.from.reference, "selected-source")
      assert.equal(calls[0]?.view, 1)
      assert.equal(calls[0]?.part, "web")
      assert.equal(calls[0]?.signal.aborted, false)
      assert.equal(retained, 1)
      if (delayed) {
        await p.close(); closed = true
        assert.equal(calls[0]?.signal.aborted, true)
        await act(async () => { pending.resolve(() => { mounted++ }); await pending.promise })
        assert.equal(mounted, 0)
      } else {
        assert.equal(mountElement?.textContent, "file view")
        assert.equal(mounted, 1)
      }
    } finally { if (!closed) await p.close() }
    assert.equal(disposed, delayed ? 0 : 1)
    assert.ok(f.attachments.every(attachment => attachment.closed === 1))
  }
})

test("installed file-URL caller stops if its source is revoked during reservation", async () => {
  const f = fixture(), time = clock()
  let allowed = true, requests = 0, reads = 0, retained = 0
  const client = { ...f.client, viewFile: async () => { reads++; return new Uint8Array() } }
  const owner = { styles: createStyleOwner(), timer: time.timer, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => allowed,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => { retained++; allowed = false } }),
      loadFile: async (): Promise<KitMount> => { requests++; return () => {} },
    },
  }
  f.place("app/main/tabs").write([{ ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
    views: [{ web: "chosen.js", styles: "own", html: false }] }])
  const p = await page({ client, components: {}, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    assert.equal(retained, 1)
    assert.equal(reads, 0)
    assert.equal(requests, 0)
    assert.match(p.container.textContent ?? "", /error/u)
  } finally { await p.close() }
  assert.ok(f.attachments.every(attachment => attachment.closed === 1))
})

test("installed application components share the surrounding React context and update independently", async () => {
  const f = fixture(), time = clock(), ComponentContext = createContext("missing")
  const mounts = deferred<{ readonly first: DrawnComponent; readonly second: DrawnComponent }>()
  const renders = new Map<string, number>(), cleaned: string[] = []
  const Text = (props: { readonly size?: "small" | "medium" | "large"; readonly children?: ReactNode }) => {
    const context = useContext(ComponentContext), size = props.size ?? "none"
    renders.set(size, (renders.get(size) ?? 0) + 1)
    useEffect(() => () => { cleaned.push(size) }, [])
    return createElement("strong", null, `${context}:${size}`, props.children)
  }
  const client = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: { use: () => () => {} }, timer: time.timer, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, _ctx: ViewContext, host: ViewHost) => {
        host.create("text") // A detached, never-shown component creates no React entry.
        const retired = host.create("text")
        element.append(retired.element); retired.show({ size: "small" }); retired.close()
        const first = host.create("text"), second = host.create("text")
        element.append(first.element, second.element)
        first.show({ size: "small" }); second.show({ size: "large" })
        mounts.resolve({ first, second })
        return () => { first.close(); second.close() }
      },
    },
  }
  const installed = { ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
    views: [{ web: "view.js", styles: "own" as const, html: false }] }
  f.place("app/main/tabs").write([installed])
  const tree = createElement(ComponentContext.Provider, { value: "application" }, createElement(Place, { point, input: {} }))
  const p = await page({ client, components: { text: Text }, page: owner, failure: Failure }, tree)
  try {
    const { first } = await mounts.promise
    assert.equal(renders.get("small"), 1)
    assert.equal(renders.get("large"), 1)
    const output = p.container.querySelector("strong")
    assert.equal(output?.textContent, "application:small")
    await act(async () => first.show({ size: "medium" }))
    assert.equal(renders.get("medium"), 1)
    assert.equal(renders.get("large"), 1)
    await act(async () => f.place("app/main/tabs").write([]))
    assert.equal(cleaned.length, 2)
  } finally { await p.close() }
})

test("an asynchronous application component failure reaches W1's actual fallback", async () => {
  const f = fixture(), time = clock(), reported = deferred<void>()
  let reports = 0
  const Broken = (): ReactNode => { throw new Error("broken application component") }
  const client = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: { use: () => () => {} }, timer: time.timer,
    reportError: (_error: unknown) => { reports++; reported.resolve() },
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, _ctx: ViewContext, host: ViewHost) => {
        const drawn = host.create("text")
        element.append(drawn.element); drawn.show({})
        return () => drawn.close()
      },
    },
  }
  const installed = { ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
    views: [{ web: "view.js", styles: "own" as const, html: false }] }
  f.place("app/main/tabs").write([installed])
  const p = await page({ client, components: { text: Broken }, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  try {
    await reported.promise
    assert.equal(reports, 1)
    assert.equal(f.attachments[0]?.closed, 0)
    assert.doesNotMatch(p.container.textContent ?? "", /One:component/u)
  } finally { await p.close() }
  assert.equal(f.attachments[0]?.closed, 1)
})

test("trusted native field binds W2 to the same Kit edit authority and clears on close", async () => {
  const f = fixture(), time = clock(), edit = createTypedEdit("")
  const ready = deferred<(rendered: EditRender) => void>(), bound = deferred<void>()
  const receipts: EditReceipt[] = [], appKeys = new Set<string>()
  const Native = (props: NativeFieldProps): ReactNode => {
    useLayoutEffect(() => { bound.resolve() }, [])
    for (const key of Object.keys(props)) appKeys.add(key)
    return createElement("label", null, props.label, createElement("input", { ref: props.bindInput, type: "text" }))
  }
  const client = { ...f.client, viewFile: async () => new Uint8Array([1]) }
  const owner = {
    styles: { use: () => () => {} }, timer: time.timer, reportError: (_error: unknown) => {},
    fixture: {
      allows: () => true,
      reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => (element: HTMLElement, _ctx: ViewContext, host: ViewHost) => {
        const drawn = host.create("field")
        const show = (rendered: EditRender): void => drawn.show({ type: "text", label: "Editor", value: rendered.value,
          editTransition: rendered.transition, onChange: (value: string) => { receipts.push(edit.change(value)) } })
        element.append(drawn.element); show(edit.render("")); ready.resolve(show)
        return () => { drawn.close(); edit.close() }
      },
    },
  }
  const installed = { ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
    views: [{ web: "view.js", styles: "own" as const, html: false }] }
  f.place("app/main/tabs").write([installed])
  const p = await page({ client, components: {}, nativeField: Native, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
  let input: HTMLInputElement | null = null
  try {
    const show = await ready.promise
    await bound.promise
    input = p.container.querySelector("input")
    assert.ok(input)
    const control = input, window = control.ownerDocument.defaultView!
    const type = async (value: string) => { await act(async () => { control.value = value; control.dispatchEvent(new window.Event("input", { bubbles: true })) }) }
    await type("A"); await type("AB"); await type("A")
    assert.equal(receipts.length, 3)
    await act(async () => show(edit.render("old", { kind: "ack", receipt: receipts[1]! })))
    assert.equal(control.value, "A")
    control.focus(); control.setSelectionRange(1, 1)
    await act(async () => show(edit.render("corrected", { kind: "ack", receipt: receipts[2]! })))
    assert.equal(control.value, "corrected")
    assert.equal(control.selectionStart, 1)
    for (const composition of ["first", "second"]) {
      await act(async () => {
        control.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true }))
        control.value = composition
        control.dispatchEvent(new window.Event("input", { bubbles: true }))
        const reset = edit.reset()
        show(edit.render("corrected", { kind: "reset", reset }))
        control.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true }))
      })
      assert.equal(control.value, "corrected")
    }
    assert.equal(appKeys.has("value"), false)
    assert.equal(appKeys.has("onChange"), false)
    assert.equal(appKeys.has("editTransition"), false)
  } finally { await p.close() }
  assert.equal(input?.value, "")
})

test("an absent or unsupported native binding falls back through W1", async () => {
  const presenters = [
    (_props: NativeFieldProps) => createElement("div"),
    (props: NativeFieldProps) => createElement("input", { ref: props.bindInput, type: "password" }),
  ]
  for (const Native of presenters) {
    const f = fixture(), time = clock(), reported = deferred<void>()
    const client = { ...f.client, viewFile: async () => new Uint8Array([1]) }
    const owner = {
      styles: { use: () => () => {} }, timer: time.timer, reportError: (_error: unknown) => { reported.resolve() },
      fixture: {
        allows: () => true,
        reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
        load: async () => (element: HTMLElement, _ctx: ViewContext, host: ViewHost) => {
          const drawn = host.create("field")
          element.append(drawn.element); drawn.show({ type: "text", label: "Editor", value: "fallback value", onChange: () => {} })
          return () => drawn.close()
        },
      },
    }
    const installed = { ...item("remote"), digest: `sha256:${"a".repeat(64)}`,
      views: [{ web: "view.js", styles: "own" as const, html: false }] }
    f.place("app/main/tabs").write([installed])
    const p = await page({ client, components: {}, nativeField: Native, page: owner, failure: Failure }, createElement(Place, { point, input: {} }))
    let fallback: HTMLInputElement | null = null
    try {
      await reported.promise
      assert.equal(f.attachments[0]?.closed, 0)
      fallback = p.container.querySelector(".plugin-look-field input")
      assert.ok(fallback, "W2 look must actually draw the fallback input")
      assert.equal(fallback.type, "text")
      assert.equal(fallback.value, "fallback value")
      assert.match(fallback.closest("label")?.textContent ?? "", /Editor/u)
      fallback.value = "transient draft"
    } finally { await p.close() }
    assert.equal(f.attachments[0]?.closed, 1)
    assert.equal(fallback?.value, "")
    assert.equal(fallback?.isConnected, false)
  }
})
