import { CallError } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import type { PluginClient, ViewItem } from "../../client/contracts.ts"
import { viewAttachments } from "../../client/views.ts"
import { mountView } from "../index.ts"
import type { KitMount, Mounted, PageSetup } from "../index.ts"

/** TEST-only W1 ingress for a single Host-projected data-only child. No wire, calls or state. */
let nextLocal = 0
export function mountDataOnlyChild(options: {
  readonly presentation: Omit<ViewItem, "from">; readonly input: Json; readonly element: HTMLElement; readonly page: PageSetup
  readonly signal: AbortSignal; readonly current: () => boolean
  /** Trusted app owner reads this child through its exact scoped verified claim. */
  readonly read: (view: number, part: "web" | "style", signal: AbortSignal) => Promise<Uint8Array>
  readonly failed: (reason: import("../index.ts").FailureReason) => void
}): Mounted {
  const { presentation, signal } = options
  const unavailable = () => new CallError("unavailable", "never")
  if ("from" in presentation || presentation.uses.length !== 0 || signal.aborted || !options.current() || nextLocal >= Number.MAX_SAFE_INTEGER) {throw unavailable()}
  // This local marker never crosses a transport and is not a Host source reference.
  const item: ViewItem = { ...presentation, from: { reference: `local-data-only:${++nextLocal}` } }
  // The data-only invariant means these ports must never be used. They refuse if attempted.
  const connection = { ask: () => { throw unavailable() } } as unknown as Parameters<typeof viewAttachments>[0]["connection"]
  const topics = { get: () => { throw unavailable() } } as unknown as Parameters<typeof viewAttachments>[0]["topics"]
  const attachments = viewAttachments({ connection, topics, current: (candidate) => candidate === item && !signal.aborted && options.current(), open: () => [] })
  const client = {
    view: attachments.view,
    viewFile: async (candidate: ViewItem, view: number, part: "web" | "style", readSignal: AbortSignal) => {
      if (candidate !== item || signal.aborted || readSignal.aborted || !options.current()) {throw unavailable()}
      const bytes = await options.read(view, part, readSignal)
      if (signal.aborted || readSignal.aborted || !options.current()) {throw unavailable()}
      return bytes
    },
  } as PluginClient
  const live = () => !signal.aborted && options.current()
  const wrapMount = (mount: KitMount): KitMount => async (element, context, host) => {
    if (!live()) {throw unavailable()}
    // Real DOM stays detached until the exact child is still current after mount.
    const staged = element.ownerDocument.createElement("div")
    staged.style.display = "contents"
    const dispose = await mount(staged, context, host)
    if (!live()) {
      if (typeof dispose === "function") {dispose()}
      throw unavailable()
    }
    element.replaceChildren(staged)
    return dispose
  }
  const original = options.page.fixture
  const fixture = original === undefined ? undefined : {
    allows: (candidate: ViewItem, index: number) => live() && original.allows(candidate, index),
    reserve: original.reserve.bind(original),
    ...(original.loadFile === undefined ? { load: async (bytes: Uint8Array) => {
      if (!live()) {throw unavailable()}
      const mount = await original.load(bytes)
      if (!live()) {throw unavailable()}
      return wrapMount(mount)
    } } : { loadFile: async (candidate: ViewItem, index: number, part: "web", readSignal: AbortSignal) => {
      if (!live()) {throw unavailable()}
      const mount = await original.loadFile(candidate, index, part, readSignal)
      if (!live()) {throw unavailable()}
      return wrapMount(mount)
    } }),
  }
  const page = { ...options.page, ...(fixture === undefined ? {} : { fixture }) }
  const mounted = mountView({ client, item, input: options.input, element: options.element, page, failed: options.failed })
  let closed = false
  const close = () => { if (closed) {return} closed = true; signal.removeEventListener("abort", close); try { mounted.close() } finally { attachments.disconnect() } }
  signal.addEventListener("abort", close, { once: true })
  if (signal.aborted || !options.current()) {close()}
  // A Host opening has one validated input; update requires a fresh opening.
  return Object.freeze({ close, update: () => { throw unavailable() } })
}
