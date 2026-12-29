import type { Json } from "@extension-foundation/core"
import { browserTheme, createPluginClient, inputOf } from "@extension-foundation/host/client"
import type { ClientTimer, Live, ViewItem } from "@extension-foundation/host/client"
import { createStyleOwner, mountView } from "@extension-foundation/host/dom"
import type { FixturePage, KitMount, Mounted, PageReservation } from "@extension-foundation/host/dom"
import { objectTypes } from "@notes/app-contract"
import { i8bBrowserTransport } from "./desktop-i8b-transport.ts"
import type { I8bBrowserLimits } from "./desktop-i8b-transport.ts"

/** Immutable identity comes from the actual Kit archive; all budgets are TEST inputs. */
export interface W1BrowserConfig {
  readonly plugin: string; readonly contribution: string; readonly target: string; readonly packageDigest: string
  readonly view: number; readonly webDigest: string; readonly webSize: number; readonly input: Json
  readonly clientBytes: number; readonly clientTransfers: number
  readonly pageBytes: number; readonly webCharge: number; readonly styleCharge: number
  readonly transportLimits: I8bBrowserLimits
}

interface Grant extends PageReservation { readonly part: "web" | "style"; readonly charge: number; retained: boolean; active: boolean }
const jsonObject = (value: Json): value is { readonly [key: string]: Json } =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** The actual browser page owns grants until release, or until this realm is destroyed. */
function pageGrants(config: W1BrowserConfig) {
  const grants = new Set<Grant>()
  let held = 0
  const reserve = (part: "web" | "style", maximumBytes: number): PageReservation | undefined => {
    const charge = part === "web" ? config.webCharge : config.styleCharge
    if (!Number.isSafeInteger(charge) || charge < maximumBytes || charge > config.pageBytes - held) return undefined
    const grant: Grant = { part, charge, retained: false, active: true,
      release: () => {
        if (!grant.active) return
        if (grant.retained) throw new Error("realm-owned-grant")
        grant.active = false; held -= charge; grants.delete(grant)
      },
      retainUntilRealmRetired: () => {
        if (!grant.active) throw new Error("released-fixture-grant")
        grant.retained = true
      },
    }
    held += charge; grants.add(grant)
    return grant
  }
  return { reserve, snapshot: () => ({ held, active: grants.size, retained: [...grants].filter(grant => grant.retained).length }) }
}

/** Controlled page timer; advancing it does not affect the real transport or Host. */
function pageTimer(): ClientTimer & { readonly advance: (milliseconds: number) => void } {
  let now = 0, next = 0
  const timers = new Map<number, { readonly at: number; readonly run: () => void }>()
  return {
    after: (milliseconds, run) => {
      const id = ++next
      timers.set(id, { at: now + milliseconds, run })
      return () => { timers.delete(id) }
    },
    advance: (milliseconds) => {
      if (!Number.isSafeInteger(milliseconds) || milliseconds < 0 || !Number.isSafeInteger(now + milliseconds)) throw new RangeError("bad-test-time")
      const end = now + milliseconds
      for (;;) {
        const first = [...timers].filter(([, timer]) => timer.at <= end).toSorted((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
        if (first === undefined) break
        now = first[1].at; timers.delete(first[0]); first[1].run()
      }
      now = end
    },
  }
}

function first<T>(source: Live<T>, matches: (value: T) => boolean, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let stop = () => {}
    let settled = false
    const abort = (): void => { if (!settled) { settled = true; stop(); reject(new Error("fixture-page-closed")) } }
    const check = (): void => {
      if (settled) return
      const value = source.read()
      if (value !== undefined && matches(value)) { settled = true; signal.removeEventListener("abort", abort); stop(); resolve(value) }
    }
    if (signal.aborted) { abort(); return }
    signal.addEventListener("abort", abort, { once: true })
    stop = source.watch(check)
    if (settled) stop(); else check()
  })
}

async function verifiedKitMount(bytes: Uint8Array, config: W1BrowserConfig): Promise<KitMount> {
  if (bytes.length !== config.webSize) throw new Error("fixture-web-size-mismatch")
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)))
  const hex = Array.from(digest, value => value.toString(16).padStart(2, "0")).join("")
  if (`sha256:${hex}` !== config.webDigest) throw new Error("fixture-web-digest-mismatch")
  const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: "text/javascript" }))
  try {
    const module: unknown = await import(url)
    if (typeof module !== "object" || module === null || !("mount" in module) || typeof module.mount !== "function") throw new Error("fixture-mount-missing")
    return module.mount as KitMount
  } finally { URL.revokeObjectURL(url) }
}

/** Called only by a pinned TEST bundle served by the disposable fixture server. */
export async function startW1Browser(config: W1BrowserConfig) {
  for (const value of [config.clientBytes, config.clientTransfers, config.pageBytes, config.webCharge, config.styleCharge]) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError("fixture-budget-required")
  }
  const transport = i8bBrowserTransport(config.transportLimits)
  const errors: string[] = []
  const client = createPluginClient({ transport, assets: { budgetBytes: config.clientBytes, maxTransfers: config.clientTransfers, crypto: crypto.subtle },
    reportError: () => { errors.push("client-error") } })
  if (!jsonObject(config.input) || typeof config.input.projectId !== "string") {
    client.close(); throw new Error("fixture-project-required")
  }
  client.setOpen([{ type: objectTypes.project, id: [config.input.projectId] }])
  const theme = browserTheme(document, window)
  const timer = pageTimer()
  const grants = pageGrants(config)
  const styles = createStyleOwner()
  let loadGate: PromiseWithResolvers<void> | undefined
  let mountGate: PromiseWithResolvers<void> | undefined
  let loadEntered: PromiseWithResolvers<void> | undefined
  let mountEntered: PromiseWithResolvers<void> | undefined
  let loadFinished: PromiseWithResolvers<void> | undefined
  let cleanupFinished: PromiseWithResolvers<void> | undefined
  let loads = 0, verified = 0, mounts = 0, cleanups = 0
  let images = 0
  let mounted: Mounted | undefined
  let closed = false
  let selection: AbortController | undefined
  const root = document.getElementById("root")
  if (root === null) throw new Error("fixture-root-missing")
  const failures: string[] = []
  const start = async (): Promise<void> => {
    if (closed) throw new Error("fixture-page-closed")
    selection?.abort()
    const selected = new AbortController()
    selection = selected
    await first(client.status, value => value === "open", selected.signal)
    const listing = await first(client.place(config.target), value => value.some(item => item.plugin === config.plugin && item.contribution === config.contribution && item.digest === config.packageDigest), selected.signal)
    const item = listing.find(value => value.plugin === config.plugin && value.contribution === config.contribution && value.digest === config.packageDigest)
    if (item === undefined || closed || selected.signal.aborted) throw new Error("fixture-source-missing")
    if (selection === selected) selection = undefined
    const source = item.from.reference
    const fixture: FixturePage = {
      allows: (candidate: ViewItem, view: number) => !closed && view === config.view && candidate.from.reference === source &&
        candidate.plugin === config.plugin && candidate.contribution === config.contribution && candidate.digest === config.packageDigest,
      reserve: grants.reserve,
      load: async bytes => {
        loads += 1
        const gate = loadGate; if (gate !== undefined) { loadEntered?.resolve(); await gate.promise }
        let mount: KitMount
        try { mount = await verifiedKitMount(bytes, config); verified += 1 } finally { loadFinished?.resolve() }
        return async (element, ctx, host) => {
          mounts += 1
          const result = await mount(element, ctx, host)
          const pending = mountGate; if (pending !== undefined) { mountEntered?.resolve(); await pending.promise }
          if (typeof result !== "function") return result
          return () => { try { cleanups += 1; result() } finally { cleanupFinished?.resolve() } }
        }
      },
    }
    mounted?.close()
    mounted = mountView({ client, item, input: inputOf(item, config.input), element: root,
      page: { theme: theme.source, styles, timer, fixture,
        image: (candidate, view, name) => {
          if (!fixture.allows(candidate, view) || name !== "fixture://badge") return undefined
          images += 1
          let active = true
          return { url: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
            close: () => { if (active) { active = false; images -= 1 } } }
        },
        reportError: () => { errors.push("view-error") } },
      failed: reason => { failures.push(reason) } })
  }
  const close = (): void => {
    if (closed) return
    closed = true; selection?.abort(); selection = undefined
    try { mounted?.close() } finally { try { client.close() } finally { theme.close() } }
  }
  return {
    start, close, snapshot: () => ({ failures: [...failures], errors: [...errors], grants: grants.snapshot(), children: root.childElementCount, loads, verified, mounts, cleanups, images }),
    advance: timer.advance,
    holdLoad: () => { if (loadGate !== undefined) throw new Error("load-barrier-active"); loadGate = Promise.withResolvers<void>(); loadEntered = Promise.withResolvers<void>(); loadFinished = Promise.withResolvers<void>() },
    waitLoad: () => loadEntered?.promise ?? Promise.reject(new Error("load-barrier-not-set")),
    waitLoadFinished: () => loadFinished?.promise ?? Promise.reject(new Error("load-barrier-not-set")),
    releaseLoad: () => { loadGate?.resolve(); loadGate = undefined },
    holdMount: () => { if (mountGate !== undefined) throw new Error("mount-barrier-active"); mountGate = Promise.withResolvers<void>(); mountEntered = Promise.withResolvers<void>(); cleanupFinished = Promise.withResolvers<void>() },
    waitMount: () => mountEntered?.promise ?? Promise.reject(new Error("mount-barrier-not-set")),
    waitCleanup: () => cleanupFinished?.promise ?? Promise.reject(new Error("mount-barrier-not-set")),
    releaseMount: () => { mountGate?.resolve(); mountGate = undefined },
  }
}
