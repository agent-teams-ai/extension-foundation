import { CallError } from "@extension-foundation/core/run"
import type { Prepared } from "@extension-foundation/core"
import type { DrawnComponent, ViewHost } from "@extension-foundation/core/ui"
import type { PluginClient } from "../client/contracts.ts"
import type { CreateComponent } from "./index.ts"
import type { StyleOwner } from "./styles.ts"

interface Options {
  readonly document: Document; readonly way: "shared" | "own"; readonly prefix: string
  readonly sheet: string; readonly viewCss: string; readonly styles: StyleOwner; readonly key: string
  readonly declared: readonly string[]; readonly special: readonly string[]
  readonly create?: CreateComponent; readonly look?: { readonly create: CreateComponent; readonly css: string }
  readonly createField?: (onFailure: (error: unknown) => void) => DrawnComponent | undefined
  readonly live: () => boolean; readonly client: PluginClient; readonly issued: WeakSet<Prepared>
  readonly failed: (error: unknown) => void; readonly componentFailed: (error: unknown) => void; readonly report: (error: unknown) => void
  readonly releaseStyle: (stop: () => void) => void
}
const contentNode = (content: DrawnComponent["content"]): HTMLElement | ShadowRoot =>
  content.nodeType === 9 ? (content as Document).body : content as HTMLElement | ShadowRoot

function normalized(options: Options, kind: string, value: object, presentation: boolean): object {
  const properties = { ...value } as Record<string, unknown> & { editTransition?: unknown; run?: unknown }
  if (!presentation) {delete properties.editTransition}
  if (kind !== "action" || !("run" in properties)) {return properties}
  const prepared = properties.run
  if (typeof prepared !== "object" || prepared === null || !options.issued.has(prepared as Prepared)) {throw new CallError("unavailable", "never")}
  delete properties.run
  return { ...properties, onPress: () => {
    if (!options.live()) {return}
    void options.client.runPrepared(prepared as Prepared).catch(options.report)
  } }
}

/** App components remain detached until show, including during discarded React renders. */
export function componentHost(options: Options): { readonly host: ViewHost; readonly close: () => void; readonly refresh: () => void } {
  const active = new Set<() => void>()
  const reported = new Set<string>()
  const pending = new Set<() => boolean>()
  let sequence = 0
  let closed = false
  const refresh = (): void => {
    for (const install of pending) {
      try { if (install()) {pending.delete(install)} }
      catch (error) { pending.delete(install); options.report(error); options.componentFailed(error) }
    }
  }
  const create = (kind: string): DrawnComponent => {
    if (closed || !options.live()) {throw new CallError("unavailable", "never")}
    if (kind.includes("/") && (!options.declared.includes(kind) || !options.special.includes(kind))) {throw new CallError("unavailable", "never")}
    let drawn: DrawnComponent | undefined
    let look = false
    let trustedField = false
    let generation = 0
    let lastProps: object | undefined
    const slot = options.way === "own" ? options.document.createElement("slot") : undefined
    const element = slot ?? options.document.createElement("span")
    element.style.display = "contents"
    element.setAttribute("data-plugin-border", "")
    if (slot !== undefined) {slot.name = `plugin-component-${++sequence}`}
    const holder = options.document.createElement("span")
    holder.style.display = "contents"
    holder.setAttribute("data-plugin-view", options.prefix)
    const content = options.way === "own" ? holder.attachShadow({ mode: "open" }) : holder
    let detach: (() => void) | undefined
    let shown = false
    const attach = (current: DrawnComponent, fallback: boolean): (() => void) => {
      let releases: (() => void)[] = []
      try {
        if (options.way === "own") {
          const root = element.getRootNode()
          if (root.nodeType !== 11 || !("host" in root) || slot === undefined) {throw new CallError("unavailable", "never")}
          current.element.slot = slot.name
          ;(root as ShadowRoot).host.append(current.element)
          releases.push(options.styles.use(content as ShadowRoot, `${options.key}:page`, options.sheet))
          releases.push(options.styles.use(content as ShadowRoot, `${options.key}:view`, options.viewCss))
        } else {element.append(current.element)}
        contentNode(current.content).append(holder)
        if (fallback && options.look !== undefined) {
          const install = (): boolean => {
            if (!current.element.isConnected) {return false}
            const root = options.way === "shared" ? options.document : current.element.getRootNode()
            if (root.nodeType !== 9 && (root.nodeType !== 11 || !("host" in root))) {return false}
            releases.push(options.styles.use(root as Document | ShadowRoot, "plugin-look", options.look!.css))
            return true
          }
          if (!install()) { pending.add(install); releases.push(() => { pending.delete(install) }) }
        }
        refresh()
      } catch (error) {
        releases = releases.toReversed()
        for (const release of releases) {options.releaseStyle(release)}
        try { holder.remove() } catch (cleanupError) { options.report(cleanupError) }
        try { current.element.remove() } catch (cleanupError) { options.report(cleanupError) }
        throw error
      }
      return () => {
        releases = releases.toReversed()
        for (const release of releases) {options.releaseStyle(release)}
        try { holder.remove() } catch (error) { options.report(error) }
        try { current.element.remove() } catch (error) { options.report(error) }
      }
    }
    const close = () => {
      if (!shown) {return}
      shown = false; active.delete(close); generation += 1
      const previous = drawn; drawn = undefined
      trustedField = false
      try { previous?.close() } finally { detach?.(); detach = undefined }
    }
    const failure = (error: unknown): void => {
      if (closed || !shown || !options.live()) {return}
      if (!look && options.look !== undefined && lastProps !== undefined) {
        if (!reported.has(kind)) { reported.add(kind); options.report(error) }
        const props = lastProps
        try { close() } catch (cleanupError) { options.report(cleanupError) }
        look = true
        show(props)
        return
      }
      options.report(error)
      try { close() } catch (cleanupError) { options.report(cleanupError) }
      options.componentFailed(error)
    }
    const show = (props: object): void => {
      if (closed || !options.live()) {return}
      lastProps = props
      try {
        if (drawn === undefined) {
          if (!look) {
            const current = ++generation
            const onFailure = (error: unknown): void => { if (current === generation) {failure(error)} }
            if (kind === "field" && options.createField !== undefined) {
              drawn = options.createField(onFailure)
              trustedField = drawn !== undefined
            } else {drawn = options.create?.(kind, onFailure)}
            if (drawn === undefined) {look = true}
          }
          if (look) {drawn = options.look?.create(kind)}
          if (drawn === undefined) {throw new CallError("unavailable", "never")}
        }
        if (!shown) { detach = attach(drawn, look); shown = true; active.add(close) }
        drawn.show(normalized(options, kind, props, look || trustedField))
      } catch (error) {
        if (shown) {failure(error)}
        else { generation += 1; drawn = undefined; options.report(error); options.componentFailed(error) }
      }
    }
    return { element, content, show, close }
  }
  return { host: { create, failed: options.failed }, refresh, close: () => {
    closed = true
    pending.clear()
    for (const stop of active) { try { stop() } catch (error) { options.report(error) } }
  } }
}
