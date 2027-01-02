import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import type { PluginClient, ViewItem } from "../client/contracts.ts"
import { inputOf } from "../client/form.ts"
import { mountView } from "./mount-view.ts"
import type { FailureReason, Mounted, PageSetup } from "./index.ts"

export type SpotWay = "before" | "after" | "around" | "instead"
export interface SpotPoint { readonly id: string }
export interface SpotOptions {
  readonly client: PluginClient
  readonly page: PageSetup
  readonly element: HTMLElement
  readonly point: SpotPoint
  readonly input: Json
  readonly failed?: (reason: FailureReason) => void
}

const ways: readonly string[] = ["before", "after", "around", "instead"]
/** The declared way of a contribution to a spot; a contribution without one is not drawn. */
export const spotWay = (item: ViewItem): SpotWay | undefined => {
  const at = item.fields.at
  return typeof at === "string" && ways.includes(at) ? at as SpotWay : undefined
}

/** One spot of the application: neighbors, wrappers and a replacement around one element. */
export function attachSpot(options: SpotOptions): Mounted {
  const { client, page, element, point } = options
  const document = element.ownerDocument
  const source = client.place(point.id)
  let input = options.input
  let inputText = canonicalJson(input)
  let closed = false
  let teardown: (() => void) | undefined
  const report = (error: unknown): void => { try { page.reportError(error) } catch { /* a report never stops cleanup */ } }
  const notify = (reason: FailureReason): void => { try { options.failed?.(reason) } catch (error) { report(error) } }
  const stop = (work: (() => void) | undefined): void => {
    if (work === undefined) {return}
    try { work() } catch (error) { report(error) }
  }

  const layout = (): void => {
    stop(teardown); teardown = undefined
    if (closed) {return}
    const items = (source.read() ?? []).filter((item) => !item.hidden)
      .map((item) => ({ item, way: spotWay(item) })).filter((entry): entry is { item: ViewItem; way: SpotWay } => entry.way !== undefined)
    if (items.length === 0) {return}
    const parent = element.parentNode
    if (parent === null) {return}
    const previous = element.nextSibling
    const anchor = document.createElement("span")
    anchor.setAttribute("data-plugin-spot", point.id)
    anchor.style.display = "contents"
    const contentHost = document.createElement("span")
    contentHost.style.display = "contents"
    parent.insertBefore(anchor, element)
    contentHost.append(element)
    anchor.append(contentHost)
    element.setAttribute("data-plugin-border", "")
    const disposers: (() => void)[] = []
    let active = true
    const hostOf = (item: ViewItem): HTMLElement => {
      const host = document.createElement("span")
      host.style.display = "contents"
      host.setAttribute("data-plugin-spot-item", item.contribution)
      return host
    }
    const mountItem = (item: ViewItem, host: HTMLElement, content: HTMLElement | undefined,
      callbacks?: { readonly drawn?: () => void; readonly failed?: () => void }): (() => void) => {
      let settled = false
      let handle: ReturnType<typeof mountView> | undefined
      const failure = (): void => {
        if (!active) {return}
        const wasDrawn = settled
        settled = true
        stop(() => handle?.close())
        host.remove()
        // A failed wrapper returns what it held to the spot; the application element never disappears.
        if (content !== undefined && content.parentNode === null) {anchor.append(content)}
        if (wasDrawn) {callbacks?.failed?.()}
        notify("error")
      }
      handle = mountView({
        client, item, input: inputOf(item, input), element: host, page,
        ...(content === undefined ? {} : { content }),
        failed: () => { failure() },
        drawn: () => {
          if (settled || !active) {return}
          if (content !== undefined && !host.contains(content)) { failure(); return }
          settled = true
          callbacks?.drawn?.()
        },
      })
      return () => { stop(() => handle?.close()) }
    }

    // `instead`: at most one after the planner; the default stays until the replacement has drawn.
    let replaced = false
    for (const { item } of items.filter((entry) => entry.way === "instead")) {
      const host = hostOf(item)
      const showDefault = (): void => {
        replaced = false
        if (active && element.parentNode !== contentHost) {contentHost.append(element)}
      }
      disposers.push(mountItem(item, host, undefined, {
        drawn: () => {
          replaced = true
          contentHost.append(host)
          if (element.parentNode === contentHost) {element.remove()}
        },
        failed: () => { showDefault() },
      }))
      disposers.push(() => {
        host.remove()
        if (!replaced) {showDefault()}
      })
    }

    // `around`: the first of the place is the outermost; each view gets the inner arrangement as its content.
    const around = items.filter((entry) => entry.way === "around")
    let inner: HTMLElement = contentHost
    for (const { item } of around.toReversed()) {
      const host = hostOf(item)
      const content = inner
      mountItem(item, host, content)
      disposers.push(() => {
        host.remove()
        if (content.parentNode === null || content.parentNode === host) {anchor.append(content)}
      })
      inner = host
    }
    if (around.length > 0) {anchor.append(inner)}

    // `before` and `after` stand as neighbors in the same parent, in the order of the place.
    let lastAfter: ChildNode | null = anchor
    for (const { item, way } of items.filter((entry) => entry.way === "before" || entry.way === "after")) {
      const host = hostOf(item)
      disposers.push(mountItem(item, host, undefined))
      if (way === "before") {
        parent.insertBefore(host, anchor)
      } else {
        parent.insertBefore(host, lastAfter === null ? null : lastAfter.nextSibling)
        lastAfter = host
      }
      disposers.push(() => { host.remove() })
    }

    teardown = () => {
      active = false
      for (const dispose of disposers.toReversed()) {stop(dispose)}
      try { if (element.parentNode !== parent || element.nextSibling !== previous) {parent.insertBefore(element, previous)} }
      catch (error) { report(error) }
      anchor.remove()
      element.removeAttribute("data-plugin-border")
    }
  }

  const watch = source.watch(layout)
  layout()
  return {
    update: (value) => {
      if (closed) {return}
      const text = canonicalJson(value)
      if (text === inputText) {return}
      inputText = text; input = JSON.parse(text) as Json
      layout()
    },
    close: () => {
      if (closed) {return}
      closed = true
      stop(watch)
      stop(teardown); teardown = undefined
    },
  }
}
