import { Component, createElement, Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { canonicalJson, type Json } from "@extension-foundation/core"
import { useValue, type PlacePoint } from "@extension-foundation/core/ui/react"
import { inputOf } from "../client/index.ts"
import type { ViewItem } from "../client/contracts.ts"
import type { FailureReason } from "../dom/index.ts"
import { spotWay, type SpotWay } from "../dom/spots.ts"
import { ViewFailure } from "./failure.ts"
import { useHost, ViewOwner } from "./context.ts"
import { ItemView } from "./view.ts"

interface Entry { readonly key: string; readonly item: ViewItem; readonly way: SpotWay; readonly input: Json; readonly mapped: Json }
interface Frame {
  readonly around: readonly Entry[]
  readonly before: readonly Entry[]
  readonly after: readonly Entry[]
  readonly instead: Entry | undefined
}

function pointId(point: PlacePoint<unknown>): string {
  const link = point.link(void 0)
  if (typeof link !== "object" || link === null || !("target" in link) || typeof link.target !== "string") {
    throw new ViewFailure("error")
  }
  return link.target
}
function jsonInput(value: unknown): Json {
  return JSON.parse(canonicalJson(value as Json)) as Json
}
/** Ways the spot itself lists; a manifest edited by hand cannot add one. */
function allowedWays(point: PlacePoint<unknown>, id: string): readonly SpotWay[] | undefined {
  void id
  const at = (point as { readonly at?: readonly SpotWay[] }).at
  return Array.isArray(at) ? at : undefined
}

/** One element the application marked; the element inside belongs to the application and is never copied. */
function SpotContent(props: { readonly element: HTMLElement; readonly onPlaced?: () => void }): ReactNode {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const target = ref.current
    if (target === null) {return}
    const active = target.ownerDocument.activeElement as HTMLElement | null
    target.append(props.element)
    if (active !== null && typeof active.focus === "function" && active.isConnected && target.ownerDocument.activeElement !== active) {active.focus()}
    props.onPlaced?.()
  }, [props.element])
  return createElement("span", { ref, style: { display: "contents" }, "data-plugin-spot-content": "" })
}

function SpotItem(props: { readonly entry: Entry; readonly container: HTMLElement; readonly content: HTMLElement | undefined
  readonly onDrawn: (key: string) => void; readonly onFailed: (key: string) => void }): ReactNode {
  const { entry, content } = props
  const placed = (): void => {
    if (content !== undefined && !props.container.contains(content)) {props.onFailed(entry.key); return}
    props.onDrawn(entry.key)
  }
  useEffect(() => { if (content === undefined) {props.onDrawn(entry.key)} }, [entry.key])
  return createElement(ItemView, {
    item: entry.item, input: entry.mapped,
    ...(content === undefined ? {} : { content, children: createElement(SpotContent, { element: content, onPlaced: placed }) }),
    drawn: placed,
    failed: (_reason: FailureReason) => { props.onFailed(entry.key) },
  })
}

class SpotFailureBoundary extends Component<{ readonly onFailed: () => void; readonly children?: ReactNode }, { readonly failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { readonly failed: boolean } {return { failed: true }}
  override componentDidCatch(): void {this.props.onFailed()}
  override render(): ReactNode {return this.state.failed ? null : this.props.children}
}

function SpotBody(props: { readonly id: string; readonly entries: readonly Entry[]; readonly children?: ReactNode }): ReactNode {
  const [holder] = useState(() => createElementPlaceholder())
  const rootRef = useRef<HTMLSpanElement>(null)
  const lastFocused = useRef<HTMLElement | null>(null)
  const containers = useRef(new Map<string, HTMLElement>())
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set())
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const live = useMemo(() => props.entries.filter((entry) => !failed.has(entry.key)), [props.entries, failed])
  const containerOf = (key: string): HTMLElement => {
    let container = containers.current.get(key)
    if (container === undefined) {
      container = document.createElement("span")
      container.style.display = "contents"
      container.setAttribute("data-plugin-spot-item", key)
      containers.current.set(key, container)
    }
    return container
  }
  const frame: Frame = useMemo(() => ({
    around: live.filter((entry) => entry.way === "around"),
    before: live.filter((entry) => entry.way === "before"),
    after: live.filter((entry) => entry.way === "after"),
    instead: live.find((entry) => entry.way === "instead"),
  }), [live])
  // The innermost around view gets the application element; each outer one wraps its inner neighbor.
  const content = new Map<string, HTMLElement>()
  let inner = holder
  for (const entry of [...frame.around].reverse()) {
    content.set(entry.key, inner)
    inner = containerOf(entry.key)
  }
  useEffect(() => {
    const document = rootRef.current?.ownerDocument
    if (document === undefined) {return}
    const remember = (event: Event): void => { if (event.target !== null) {lastFocused.current = event.target as HTMLElement} }
    document.addEventListener("focusin", remember)
    return () => { document.removeEventListener("focusin", remember) }
  }, [])
  const markDrawn = (key: string): void => { setDrawn((current) => current.has(key) ? current : new Set([...current, key])) }
  const markFailed = (key: string): void => { setFailed((current) => current.has(key) ? current : new Set([...current, key])) }
  useLayoutEffect(() => {
    const root = rootRef.current
    const parent = root?.parentNode
    if (root === null || parent === null || parent === undefined) {return}
    holder.setAttribute("data-plugin-border", "")
    const active = root.ownerDocument.activeElement as HTMLElement | null
    const wanted = new Set(live.map((entry) => entry.key))
    for (const [key, container] of containers.current) {
      if (!wanted.has(key)) {container.remove(); containers.current.delete(key)}
    }
    for (const entry of frame.before) {parent.insertBefore(containerOf(entry.key), root)}
    let lastAfter: Node = root
    for (const entry of frame.after) {
      const container = containerOf(entry.key)
      parent.insertBefore(container, lastAfter.nextSibling)
      lastAfter = container
    }
    const replacementShown = frame.instead !== undefined && drawn.has(frame.instead.key)
    if (frame.around.length === 0 && !replacementShown && holder.parentNode !== root) {root.append(holder)}
    if (frame.instead !== undefined) {
      const container = containerOf(frame.instead.key)
      root.append(container)
      if (replacementShown && holder.parentNode === root) {holder.remove()}
    }
    if (frame.around.length > 0) {
      if (inner.parentNode !== root) {root.append(inner)}
      if (frame.around.every((entry) => !drawn.has(entry.key)) && holder.parentNode === null) {root.append(holder)}
    }
    const current = root.ownerDocument.activeElement
    const restoreFocus = (current === null || current === root.ownerDocument.body)
      ? (lastFocused.current?.isConnected === true ? lastFocused.current : null)
      : (active !== null && active.isConnected ? active : null)
    if (restoreFocus !== null && typeof restoreFocus.focus === "function" && root.ownerDocument.activeElement !== restoreFocus) {
      try { restoreFocus.focus() } catch { /* focus is best effort */ }
    }
    return () => {
      if (holder.parentNode === root) {holder.remove()}
    }
  })
  return createElement(Fragment, null,
    createElement("span", { ref: rootRef, style: { display: "contents" }, "data-plugin-spot": props.id }),
    createPortal(props.children, holder),
    ...live.map((entry) => createPortal(createElement(SpotFailureBoundary, { onFailed: () => { markFailed(entry.key) } },
      createElement(SpotItem, {
        entry, container: containerOf(entry.key), content: content.get(entry.key),
        onDrawn: markDrawn, onFailed: markFailed,
      })), containerOf(entry.key), entry.key)))
}
function createElementPlaceholder(): HTMLElement {
  const element = document.createElement("span")
  element.style.display = "contents"
  return element
}

/** Marks an element of the application for contributions before, after, around or instead. */
export function Spot<I>(props: {
  readonly point: PlacePoint<I>
  readonly input: NoInfer<I>
  readonly children?: ReactNode
}): ReactNode {
  const host = useHost()
  const owner = useContext(ViewOwner)
  const id = pointId(props.point)
  if (owner !== undefined && id.split("/").slice(0, 2).join("/") !== owner) {throw new ViewFailure("error")}
  const source = host.client.place(id)
  const items = useValue(source)
  const text = canonicalJson(jsonInput(props.input))
  const input = useMemo(() => JSON.parse(text) as Json, [text])
  const allowed = allowedWays(props.point, id)
  const entries = useMemo<readonly Entry[]>(() => (items ?? []).filter((item) => !item.hidden).flatMap((item) => {
    const way = spotWay(item)
    if (way === undefined || (allowed !== undefined && !allowed.includes(way))) {return []}
    const key = JSON.stringify([item.id, item.plugin, item.version, item.digest, item.contribution, item.from.reference, item.settings ?? null, way])
    return [{ key, item, way, input, mapped: inputOf(item, input) }]
  }), [items, input, allowed === undefined ? "*" : allowed.join(",")])
  if (entries.length === 0) {return createElement(Fragment, null, props.children)}
  return createElement(SpotBody, { id, entries, ...(props.children === undefined ? {} : { children: props.children }) })
}
