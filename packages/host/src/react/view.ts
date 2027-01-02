import {
  createElement, Fragment, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ElementType, type ReactNode,
} from "react"
import { canonicalJson, type Json } from "@extension-foundation/core"
import { ComponentsProvider } from "@extension-foundation/core/ui/react"
import type { ViewAttachment, ViewItem } from "../client/contracts.ts"
import { mountView, type FailureReason, type Mounted as InstalledMount, type PageSetup } from "../dom/index.ts"
import { browserTimer } from "../client/options.ts"
import type { BuiltIn } from "./contracts.ts"
import { FailureBoundary, missingComponent, unavailablePlace, ViewFailure } from "./failure.ts"
import { useHost, useNestedPlace, ViewOwner } from "./context.ts"
import { builtInView, type ViewProps } from "./loader.ts"
import { createDrawnComponents, DrawnPortals } from "./drawn-components.ts"
import { nativeField } from "./native-field.ts"
import { windowOpener, type WindowFace } from "../dom/windows.ts"
import { useWindows } from "./windows.ts"

interface ItemProps { readonly item: ViewItem; readonly input: Json; readonly children?: ReactNode
  readonly content?: HTMLElement; readonly drawn?: () => void; readonly failed?: (reason: FailureReason) => void }
function Ready(props: { readonly loaded: ElementType<ViewProps>; readonly attachment: ViewAttachment; readonly ready: () => void
  readonly drawn?: () => void
  readonly children?: ReactNode
  readonly container: { readonly current: HTMLSpanElement | null } }): ReactNode {
  useEffect(() => { props.ready(); props.drawn?.() }, [props.ready])
  return createElement("span", { ref: props.container, style: { display: "contents" } },
    createElement(props.loaded, { ctx: props.attachment.ctx, ...(props.children === undefined ? {} : { children: props.children }) }))
}
function BuiltInMounted(props: ItemProps & { readonly build: BuiltIn; readonly attempt: number }): ReactNode {
  const host = useHost()
  const nestedPlace = useNestedPlace()
  const windows = useWindows()
  const container = useRef<HTMLSpanElement>(null)
  const live = useRef(false)
  const drawnPlace = useRef<unknown>(undefined)
  const identity = attachmentKey(props.item, props.input)
  const [attachment, setAttachment] = useState<ViewAttachment>()
  const [timedOut, timeout] = useState(false)
  const [stopTimer, saveTimer] = useState<() => void>(() => () => {})
  const resolve = useMemo(() => (kind: string): ElementType => {
    if (kind === "place") {return nestedPlace}
    const [, standard] = Object.entries(host.components).find(([name]) => name === kind) ?? []
    const component = standard ?? host.special?.(kind)
    if (component === undefined) {return missingComponent()}
    // The core bridge supplies the props belonging to the selected named component.
    return component as ElementType
  }, [host.components, host.special, nestedPlace])
  useEffect(() => {
    live.current = true
    const opener = windowOpener({ document, owner: props.item.plugin, container: () => container.current ?? undefined,
      live: () => live.current,
      ...(host.page?.trusted === undefined ? {} : { trusted: host.page.trusted }),
      ...(host.page?.windows === undefined ? {} : { frames: host.page.windows }),
      draw: (_placeId, input, body) => { const key = windows.add({ place: drawnPlace.current, input, body }); return () => { windows.remove(key) } },
    })
    const owned = host.client.view(props.item, props.input, {
      root: document, styles: document.head, overlay: document.body, place: unavailablePlace, theme: host.theme,
      open: (place, face) => { drawnPlace.current = place; return opener.open(place, face as WindowFace) },
    })
    setAttachment(owned)
    let active = true
    let stop: () => void
    try {
      stop = (host.timer ?? browserTimer).after(10_000, () => { if (active) {timeout(true)} })
    } catch (error) {
      active = false
      try { owned.close() } catch (closeError) {
        throw new AggregateError([error, closeError], "view timer setup and attachment close failed", { cause: closeError })
      }
      throw error
    }
    saveTimer(() => stop)
    return () => {
      active = false
      live.current = false
      try { stop() } catch (error) {
        try { owned.close() } catch (closeError) {
          throw new AggregateError([error, closeError], "view timer cancellation and attachment close failed", { cause: closeError })
        }
        throw error
      }
      owned.close()
    }
  }, [host.client, host.timer, host.theme, identity])
  const ready = useCallback(() => { stopTimer() }, [stopTimer])
  const loaded = useMemo(() => builtInView(props.build, props.item, props.attempt),
    [props.build.plugin, props.build.version, props.build.digest, props.item.contribution, props.attempt])
  if (timedOut) {throw new ViewFailure("timeout")}
  return attachment === undefined ? null : createElement(ViewOwner.Provider, { value: props.item.plugin },
    createElement(ComponentsProvider, { resolve }, createElement(Suspense, { fallback: null },
      createElement(Ready, { loaded, attachment, ready, container,
        ...(props.drawn === undefined ? {} : { drawn: props.drawn }),
        ...(props.children === undefined ? {} : { children: props.children }) }))))
}
/** W1 owns each attachment; React owns only its host element and the mount handle. */
function Installed(props: ItemProps & { readonly page: Omit<PageSetup, "theme" | "createField"> }): ReactNode {
  const host = useHost()
  const element = useRef<HTMLSpanElement>(null)
  const mounted = useRef<InstalledMount | null>(null)
  const [failure, setFailure] = useState<FailureReason>()
  const [drawn] = useState(createDrawnComponents)
  const latest = useRef({ components: host.components, special: host.special, create: props.page.create, nativeField: host.nativeField })
  useLayoutEffect(() => {
    latest.current = { components: host.components, special: host.special, create: props.page.create, nativeField: host.nativeField }
  }, [host.components, host.special, host.nativeField, props.page.create])
  const create = useCallback<NonNullable<PageSetup["create"]>>((kind, failed) => {
    const value = latest.current
    // Fields use the dedicated W2-backed creation path only.
    if (kind === "field") {return}
    if (failed !== undefined) {
      const [, standard] = Object.entries(value.components).find(([name]) => name === kind) ?? []
      const component = standard ?? value.special?.(kind)
      if (component !== undefined) {return drawn.make(component as ElementType, failed)}
    }
    return value.create?.(kind, failed)
  }, [drawn])
  const createField = useCallback<NonNullable<PageSetup["createField"]>>(failed => {
    const Presenter = latest.current.nativeField
    return Presenter === undefined ? undefined : nativeField(drawn, Presenter, failed)
  }, [drawn])
  const page = useMemo(() => ({ ...props.page, theme: host.theme, create, createField }), [props.page, host.theme, create, createField])
  const identity = sourceKey(props.item)
  useEffect(() => {
    if (element.current === null) {return}
    let active = true
    const owned = mountView({ client: host.client, item: props.item, input: props.input, element: element.current, page,
      ...(props.content === undefined ? {} : { content: props.content }),
      ...(props.drawn === undefined ? {} : { drawn: props.drawn }),
      failed: reason => { if (active) {setFailure(reason); props.failed?.(reason)} } })
    mounted.current = owned
    return () => { active = false; if (mounted.current === owned) {mounted.current = null;} owned.close() }
  }, [host.client, identity, page])
  useEffect(() => { mounted.current?.update(props.input) }, [props.input])
  useEffect(() => () => { drawn.clear() }, [drawn])
  if (failure !== undefined) {throw new ViewFailure(failure)}
  return createElement(Fragment, null, createElement("span", { ref: element, style: { display: "contents" } }),
    createElement(DrawnPortals, { store: drawn }))
}

function ReportFailure(props: { readonly onFailure: () => void }): ReactNode {
  useEffect(() => { props.onFailure() }, [])
  return null
}
export function builtInFor(item: ViewItem, builds: readonly BuiltIn[] | undefined): BuiltIn | undefined {
  return builds?.find(({ plugin, version, digest }) =>
    plugin.id === item.plugin && version === item.version && digest === item.digest)
}
export function ItemView(props: ItemProps): ReactNode {
  const host = useHost()
  const [attempt, retry] = useState(0)
  const build = builtInFor(props.item, host.builtIn)
  const fallback = (reason: FailureReason) => createElement(Fragment, null,
    props.failed === undefined ? null : createElement(ReportFailure, { onFailure: () => { props.failed?.(reason) } }),
    createElement(host.failure, {
      plugin: props.item.plugin, pluginTitle: props.item.pluginTitle, reason, repeat: () => { retry((value) => value + 1) },
    }))
  return createElement(FailureBoundary, { key: attempt, fallback }, build !== undefined
    ? createElement(BuiltInMounted, { ...props, build, attempt })
    : host.page === undefined ? fallback("no-view") : createElement(Installed, { ...props, page: host.page }))
}
/** Installed input updates go through W1, without replacing the source owner. */
export function sourceKey(item: ViewItem): string { return attachmentKey(item, null) }
/** Data identity controls attachment replacement, including a same-version reinstall. */
export function attachmentKey(item: ViewItem, input: Json): string {
  return canonicalJson([item.plugin, item.version, item.digest, item.contribution, item.from.reference, item.uses, item.settings ?? null, input])
}
