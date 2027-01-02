/** Pending authority calls and Host adoption belong to the same runtime close as native work. */
export function updateCustody() {
  const flights = new Map<object, { readonly operation: string; readonly phase: string }>()
  const waiters = new Set<() => void>()
  const stoppers = new Set<() => void>()
  const controller = new AbortController()
  const own = <A>(operation: string, phase: string, work: () => Promise<A>): Promise<A> => {
    const token = {}
    flights.set(token, { operation, phase })
    const done = Promise.withResolvers<A>()
    // Publish the original flight before a port can synchronously re-enter its caller.
    void Promise.resolve().then(work).then(done.resolve, done.reject)
    return done.promise.finally(() => {
      flights.delete(token)
      if (flights.size === 0) { for (const notify of waiters) {notify();} waiters.clear() }
    })
  }
  return {
    own,
    signal: controller.signal,
    closed: () => controller.signal.aborted,
    onClose: (stop: () => void) => { if (controller.signal.aborted) {stop();} else {stoppers.add(stop)} },
    close: () => { controller.abort(); for (const stop of stoppers) {stop();} stoppers.clear() },
    snapshot: () => [...flights.values()].map(value => Object.freeze({ ...value })),
    drained: () => flights.size === 0 ? Promise.resolve() : new Promise<void>(resolve => { waiters.add(resolve) }),
  }
}
export type UpdateCustody = ReturnType<typeof updateCustody>
