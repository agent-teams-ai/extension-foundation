import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export function useValue<V>(cell: { read: () => V; watch: (listener: () => void) => () => void }): V {
  const subscribe = useCallback((listener: () => void) => cell.watch(listener), [cell])
  const read = () => cell.read()
  return useSyncExternalStore(subscribe, read, read)
}

export interface Answer<T> { value?: T; error?: unknown; loading: boolean }

/** Reads on mount and when `deps` change. The answer of an older run is ignored; errors are data. */
export function useCall<T>(read: () => Promise<T>, deps: readonly unknown[]): Answer<T> & { reload: () => void } {
  const [answer, setAnswer] = useState<Answer<T>>({ loading: true })
  const [run, setRun] = useState(0)
  useEffect(() => {
    let stale = false
    setAnswer(({ value }) => ({ ...(value !== undefined && { value }), loading: true }))
    const call = async () => read()
    void call().then(
      (value) => { if (!stale) setAnswer({ value, loading: false }) },
      (error: unknown) => { if (!stale) setAnswer({ error, loading: false }) },
    )
    return () => { stale = true }
  }, [...deps, run])
  const reload = useCallback(() => setRun((count) => count + 1), [])
  return { ...answer, reload }
}
