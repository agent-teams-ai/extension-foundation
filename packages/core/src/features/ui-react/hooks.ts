import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export function useValue<V>(cell: { read: () => V; watch: (listener: () => void) => () => void }): V {
  const subscribe = useCallback((listener: () => void) => cell.watch(listener), [cell])
  const read = () => cell.read()
  return useSyncExternalStore(subscribe, read, read)
}

export interface Answer<T> { value?: T; error?: unknown; loading: boolean }

const sameDeps = (left: readonly unknown[], right: readonly unknown[]): boolean =>
  left.length === right.length && left.every((value, index) => Object.is(value, right.at(index)))

/**
 * Reads on mount and when `deps` change. The answer of an older run is ignored; errors are data.
 * A value belongs to its `deps`: after a change it is gone at once, `reload()` keeps it while reading.
 */
export function useCall<T>(read: () => Promise<T>, deps: readonly unknown[]): Answer<T> & { reload: () => void } {
  const [answer, setAnswer] = useState<Answer<T> & { deps: readonly unknown[] }>({ loading: true, deps })
  const [run, setRun] = useState(0)
  useEffect(() => {
    let stale = false
    setAnswer((previous) => ({
      ...(sameDeps(previous.deps, deps) && previous.value !== undefined && { value: previous.value }), loading: true, deps,
    }))
    const call = async () => read()
    void call().then(
      (value) => { if (!stale) setAnswer({ value, loading: false, deps }) },
      (error: unknown) => { if (!stale) setAnswer({ error, loading: false, deps }) },
    )
    return () => { stale = true }
  }, [...deps, run])
  const reload = useCallback(() => setRun((count) => count + 1), [])
  const { deps: answered, ...current } = answer
  return { ...(sameDeps(answered, deps) ? current : { loading: true }), reload }
}
