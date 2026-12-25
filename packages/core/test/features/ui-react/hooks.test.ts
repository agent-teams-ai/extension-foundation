import assert from "node:assert/strict"
import test from "node:test"
import { Window } from "happy-dom"
import { act, createElement } from "react"

const window = new Window()
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
const { createRoot } = await import("react-dom/client")
const ui: typeof import("../../../src/features/ui-react/index.tsx") = await import(new URL("../../../dist/ui-react.js", import.meta.url).href)

function deferred() {
  let resolve!: (value: string) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<string>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

async function mount<P extends object>(use: (props: P) => void, first: P) {
  const Probe = (props: P) => { use(props); return null }
  const root = createRoot(document.createElement("div"))
  const render = async (props: P) => { await act(async () => { root.render(createElement(Probe, props)) }) }
  await render(first)
  return { render, close: async () => { await act(async () => { root.unmount() }) } }
}

test("useCall ignores the answer of an older run that arrives last", async () => {
  const calls = [deferred(), deferred()]
  let result: { value?: string; loading: boolean } | undefined
  const view = await mount(({ id }: { id: number }) => { result = ui.useCall(() => calls[id]!.promise, [id]) }, { id: 0 })
  assert.equal(result?.loading, true)
  await view.render({ id: 1 })
  await act(async () => { calls[1]!.resolve("second") })
  await act(async () => { calls[0]!.resolve("first") })
  assert.deepEqual({ value: result?.value, loading: result?.loading }, { value: "second", loading: false })
  await view.close()
})

test("useCall keeps errors as data, also a synchronous one, and reloads", async () => {
  let attempt = 0
  let result: { value?: string; error?: unknown; loading: boolean; reload: () => void } | undefined
  const view = await mount(() => {
    result = ui.useCall(() => { if (attempt++ === 0) throw new Error("no"); return Promise.resolve("yes") }, [])
  }, {})
  assert.match(String(result?.error), /no/u)
  assert.equal(result?.loading, false)
  await act(async () => { result?.reload() })
  assert.deepEqual({ value: result?.value, error: result?.error }, { value: "yes", error: undefined })
  await view.close()
})

test("useValue follows the cell and stops watching on close", async () => {
  let value = 1
  const listeners = new Set<() => void>()
  const cell = { read: () => value, watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  let seen = 0
  const view = await mount(() => { seen = ui.useValue(cell) }, {})
  await act(async () => { value = 2; for (const listener of listeners) listener() })
  assert.equal(seen, 2)
  await view.close()
  assert.equal(listeners.size, 0)
})
