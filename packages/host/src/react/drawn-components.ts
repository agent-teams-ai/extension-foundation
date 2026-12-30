import { Component, createElement, useLayoutEffect, useRef, useSyncExternalStore, type ElementType, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { DrawnComponent } from "@extension-foundation/core/ui"

interface Snapshot { readonly props: object; readonly revision: number; readonly generation: number }
interface Entry {
  readonly id: number; readonly element: HTMLElement; readonly content: HTMLElement; readonly component: ElementType
  readonly read: () => Snapshot; readonly watch: (listener: () => void) => () => void; readonly close: () => void
  readonly failed: (error: unknown, snapshot: Snapshot) => void
}
const same = (left: object, right: object): boolean => {
  const a = Object.entries(left), b = Object.entries(right)
  return a.length === b.length && a.every(([key, value]) => b.some(([other, next]) => key === other && Object.is(value, next)))
}

/** Page-local portals use the application's React root; detached drawings own no registration. */
export function createDrawnComponents() {
  const entries = new Set<Entry>(), listeners = new Set<() => void>()
  let snapshot: readonly Entry[] = [], scheduled = false, sequence = 0
  const publish = (): void => {
    if (scheduled) {return}
    scheduled = true
    queueMicrotask(() => { scheduled = false; snapshot = [...entries]; for (const listener of listeners) {listener()} })
  }
  const make = (component: ElementType, failed: (error: unknown) => void): DrawnComponent => {
    const element = document.createElement("span"), content = document.createElement("span")
    element.style.display = "contents"; content.style.display = "contents"
    const watchers = new Set<() => void>()
    let active = false, generation = 0, revision = 0, pending = false
    let value: Snapshot = { props: {}, revision, generation }
    const notify = (): void => {
      if (pending) {return}
      pending = true
      queueMicrotask(() => { pending = false; if (active) {for (const listener of watchers) {listener()}} })
    }
    let entry: Entry
    const close = (): void => { if (active) { active = false; generation++; entries.delete(entry); publish() } }
    entry = {
      id: ++sequence, element, content, component, close,
      read: () => value,
      watch: listener => { watchers.add(listener); return () => { watchers.delete(listener) } },
      failed: (error, observed) => { if (active && observed.generation === generation && observed.revision === revision) {failed(error)} },
    }
    return {
      element, content,
      show: props => {
        if (!active) { active = true; entries.add(entry); generation++; revision++; value = { props, revision, generation }; publish(); return }
        if (same(value.props, props)) {return}
        revision++; value = { props, revision, generation }; notify()
      },
      close,
    }
  }
  return {
    make,
    read: () => snapshot,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    clear: () => { for (const entry of Array.from(entries)) {entry.close()} },
  }
}

function Content({ content }: { readonly content: HTMLElement }): ReactNode {
  const element = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    element.current?.append(content)
    return () => { content.remove() }
  }, [content])
  return createElement("span", { ref: element, style: { display: "contents" } })
}
class PortalBoundary extends Component<{ readonly failed: (error: unknown) => void; readonly revision: number; readonly children?: ReactNode }, { readonly broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError(): { broken: boolean } { return { broken: true } }
  override componentDidCatch(error: unknown): void { this.props.failed(error) }
  override componentDidUpdate(previous: Readonly<{ readonly revision: number }>): void {
    if (this.state.broken && previous.revision !== this.props.revision) {this.setState({ broken: false })}
  }
  override render(): ReactNode { return this.state.broken ? null : this.props.children }
}
function Portal({ entry }: { readonly entry: Entry }): ReactNode {
  const value = useSyncExternalStore(entry.watch, entry.read, entry.read)
  return createPortal(createElement(PortalBoundary, { key: value.generation, revision: value.revision, failed: error => { entry.failed(error, value) } },
    createElement(entry.component, value.props, createElement(Content, { content: entry.content }))), entry.element)
}
export function DrawnPortals({ store }: { readonly store: ReturnType<typeof createDrawnComponents> }): ReactNode {
  const entries = useSyncExternalStore(store.watch, store.read, store.read)
  return entries.map(entry => createElement(Portal, { key: entry.id, entry }))
}
