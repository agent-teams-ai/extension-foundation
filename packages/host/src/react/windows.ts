import { createContext, createElement, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { PlacePoint } from "@extension-foundation/core/ui/react"
import { Place } from "./place.ts"

export interface Entry { readonly key: number; readonly place: unknown; readonly input: unknown; readonly body: HTMLElement }
export interface WindowStore {
  add(entry: Omit<Entry, "key">): number
  remove(key: number): void
}
interface State { entries: readonly Entry[]; readonly listeners: Set<() => void> }

function createStore(store: State): WindowStore {
  const change = (entries: readonly Entry[]): void => {
    store.entries = entries
    for (const listener of [...store.listeners]) {listener()}
  }
  let sequence = 0
  return {
    add: (entry) => {
      const key = ++sequence
      change([...store.entries, { ...entry, key }])
      return key
    },
    remove: (key) => { change(store.entries.filter((value) => value.key !== key)) },
  }
}

export const Windows = createContext<WindowStore | undefined>(undefined)
export function useWindows(): WindowStore {
  const store = useContext(Windows)
  if (store === undefined) {throw new Error("PluginHost is required")}
  return store
}

/** Windows opened by built-in views: the place each one shows is drawn inside the application's React tree. */
export function WindowsLayer(props: { readonly children?: ReactNode }) {
  const state = useMemo<State>(() => ({ entries: [], listeners: new Set() }), [])
  const store = useMemo(() => createStore(state), [state])
  const entries = useSyncExternalStore((listener) => {
    state.listeners.add(listener)
    return () => { state.listeners.delete(listener) }
  }, () => state.entries)
  return createElement(Windows.Provider, { value: store }, props.children,
    ...entries.map((entry) => createPortal(createElement(Place, { point: entry.place as PlacePoint<unknown>, input: entry.input }),
      entry.body, entry.key)))
}
