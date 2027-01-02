import type { Json } from "@extension-foundation/core"
import type { PluginClient, ViewItem } from "../client/contracts.ts"
import { inputOf } from "../client/form.ts"
import { mountView } from "./mount-view.ts"
import type { PageSetup } from "./index.ts"

/** One place drawn inside a window: the contributions of the opened place, in order. */
export function windowContent(options: {
  readonly document: Document
  readonly client: PluginClient
  readonly page: PageSetup
  readonly report: (error: unknown) => void
}) {
  return (placeId: string, input: unknown, body: HTMLElement): (() => void) => {
    const source = options.client.place(placeId)
    const mounted = new Map<string, { readonly element: HTMLElement; readonly view: ReturnType<typeof mountView> }>()
    let closed = false
    const keyOf = (item: ViewItem): string => JSON.stringify([item.id, item.plugin, item.version, item.digest,
      item.contribution, item.from.reference, item.settings ?? null])
    const draw = (): void => {
      if (closed) {return}
      const items = (source.read() ?? []).filter((item) => !item.hidden)
      const wanted = new Set(items.map(keyOf))
      for (const [key, entry] of mounted) {
        if (!wanted.has(key)) {
          try { entry.view.close() } catch (error) { options.report(error) }
          entry.element.remove()
          mounted.delete(key)
        }
      }
      for (const item of items) {
        const key = keyOf(item)
        if (mounted.has(key)) {continue}
        const element = options.document.createElement("div")
        element.style.display = "contents"
        element.setAttribute("data-plugin-window-item", item.contribution)
        body.append(element)
        const view = mountView({ client: options.client, item, input: inputOf(item, input as Json), element, page: options.page,
          failed: (reason) => { options.report(new Error(`window item ${item.contribution} failed: ${reason}`)) } })
        mounted.set(key, { element, view })
      }
    }
    const stop = source.watch(draw)
    draw()
    return () => {
      if (closed) {return}
      closed = true
      try { stop() } catch (error) { options.report(error) }
      for (const entry of mounted.values()) {
        try { entry.view.close() } catch (error) { options.report(error) }
        entry.element.remove()
      }
      mounted.clear()
    }
  }
}
