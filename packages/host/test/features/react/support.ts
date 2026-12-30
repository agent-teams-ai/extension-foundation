import { JSDOM } from "jsdom"
import { act, createElement, StrictMode, type ComponentType, type ReactNode } from "react"
import type { Json, Plugin } from "@extension-foundation/core"
import { CallError, createViewContext } from "@extension-foundation/core/run"
import type { PluginClient, ViewItem } from "../../../src/client/contracts.ts"
import type { ClientTimer } from "../../../src/client/options.ts"
import { PluginHost, type FailureProps, type PluginHostProps } from "../../../src/react/index.ts"

export function live<T>(initial?: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    read: () => value,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    write: (next: T) => { value = next; for (const listener of listeners) listener() },
    count: () => listeners.size,
  }
}
export function clock() {
  const pending = new Set<() => void>()
  const timer: ClientTimer = { after: (_milliseconds, run) => { pending.add(run); return () => { pending.delete(run) } } }
  return { timer, count: () => pending.size, expire: () => { for (const run of [...pending]) { pending.delete(run); run() } } }
}
const unused = (): never => { throw new Error("unused test port") }
export function fixture() {
  const places = new Map<string, ReturnType<typeof live<readonly ViewItem[]>>>()
  const attachments: { readonly reference: string; closed: number; readonly subscriptions: Set<() => void> }[] = []
  let closedClient = 0
  const place = (id: string) => {
    let value = places.get(id)
    if (value === undefined) { value = live<readonly ViewItem[]>(); places.set(id, value) }
    return value
  }
  const client: PluginClient = {
    status: live<"open">("open"), plugins: live([]),
    questions: { read: () => undefined, watch: () => () => {} }, commands: live([]),
    permissions: unused, settings: unused, place,
    do: { preview: unused, install: unused, update: unused, previewRollback: unused, rollback: unused, previewRemoval: unused, remove: unused, operation: unused, history: unused, enable: unused, disable: unused, inspectChoice: unused, chooseReviewed: unused, choose: unused, order: unused, answer: unused, allow: unused,
      revoke: unused, trust: unused, saveSettings: unused, callFrom: unused, runPrepared: unused, arrange: unused },
    run: unused, runPrepared: unused, setOpen: () => {},
    viewFile: () => Promise.reject(new CallError("unavailable", "never")),
    view: (item, input, ui) => {
      const record = { reference: item.from.reference, closed: 0, subscriptions: new Set<() => void>() }
      attachments.push(record)
      const context = createViewContext({ uses: [], input, ui,
        from: { ...item.from, plugin: item.plugin, version: item.version, contribution: item.contribution },
        signal: new AbortController().signal, ports: { call: unused, state: (_id, _key, initial) => ({
          read: () => initial, watch: (listener) => {
            record.subscriptions.add(listener)
            return () => { record.subscriptions.delete(listener) }
          },
        }) } })
      return { ctx: context.ctx, close: () => { record.closed++; context.close() } }
    },
    close: () => { closedClient++ },
  }
  return { client, place, attachments, closedClient: () => closedClient }
}
export function item(name: string, reference = name): ViewItem {
  return { id: `acme/one/${name}`, contribution: `acme/one/${name}`, plugin: "acme/one", pluginTitle: "One",
    version: "1.0.0", digest: "sha256:one", from: { reference }, fields: { title: name }, uses: [], views: [] }
}
export function plugin(views: Readonly<Record<string, () => Promise<unknown>>>): Plugin {
  return { kind: "plugin", id: "acme/one", contributes: Object.entries(views).map(([name, load]) => ({
    kind: "contribution", action: "add", target: "app/main/tabs", name, fields: {}, uses: [], refs: [],
    views: [{ load, styles: "shared" }],
  })) }
}
export const point = { link: (_input: Json) => ({ target: "app/main/tabs" }), add: undefined }
export const Failure: ComponentType<FailureProps> = (props) => createElement("button", { onClick: props.repeat }, `${props.pluginTitle}:${props.reason}`)
export async function page(props: Omit<PluginHostProps, "children" | "theme"> & Partial<Pick<PluginHostProps, "theme">>, children: ReactNode, strict = false) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement("div")
  document.body.append(container)
  const { createRoot } = await import("react-dom/client")
  const root = createRoot(container)
  const theme = props.theme ?? { read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {} }
  const render = async (next: ReactNode) => { await act(async () => { root.render(strict ? createElement(StrictMode, null, createElement(PluginHost, { ...props, theme }, next)) : createElement(PluginHost, { ...props, theme }, next)) }) }
  await render(children)
  return { container, render, close: async () => { await act(async () => root.unmount()); dom.window.close() } }
}
export function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((yes) => { resolve = yes })
  return { promise, resolve }
}
