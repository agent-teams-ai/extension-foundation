import { Deferred, Effect, Semaphore } from "effect"
import type { Grants, Lease, Session } from "../ports/lifetime.ts"

interface Root {
  readonly identity: object
  readonly area: string
  readonly id: string
  pending: number
  leases: number
  total: number
  readonly plugins: Set<string>
  phase: "open" | "retiring"
  retirement: Deferred.Deferred<void> | undefined
}
const keyOf = (area: string, root: string) => JSON.stringify([area, root])
const misuse = () => Object.assign(new Error("root lifetime is closed"), { code: "root-lifetime.closed" })

/** The former Actions.Roots owns all admitted work here; no generation routing or effect authority. */
interface Dependencies<Failure> {
  readonly grants: Grants<Failure>
  readonly session: Session<Failure>
  readonly dispatch: (work: Effect.Effect<void>) => void
}

interface Book<Failure> {
  readonly dependencies: Dependencies<Failure>
  readonly roots: Map<string, Root>
  readonly areas: Map<string, Deferred.Deferred<void>>
  readonly restored: Set<string>
  readonly restoration: Map<string, Semaphore.Semaphore>
  closed: boolean
}

function ready<Failure>(book: Book<Failure>, area: string) {
  const { areas } = book
  let found = areas.get(area)
  if (found === undefined) {
    found = Deferred.makeUnsafe<void>()
    areas.set(area, found)
  }
  return found
}
function find<Failure>(book: Book<Failure>, area: string, root: string) {
  const { roots, closed } = book
  if (closed) {
    throw misuse()
  }
  const key = keyOf(area, root)
  let found = roots.get(key)
  if (found === undefined) {
    found = { identity: Object.freeze({}), area, id: root, pending: 0, leases: 0, total: 0, plugins: new Set(), phase: "open", retirement: undefined }
    roots.set(key, found)
  }
  if (found.phase !== "open") {
    throw misuse()
  }
  return found
}
function settle<Failure>(book: Book<Failure>, area: string, root: string, found: Root): void {
  const { roots, closed, dependencies } = book
  if (closed || found.retirement !== undefined || found.phase !== "retiring") {
    return
  }
  // Enlist before dispatch: shutdown must also observe a queued, not-yet-started writer.
  const completed = Deferred.makeUnsafe<void>()
  found.retirement = completed
  const work = Effect.suspend(() => dependencies.grants.retireRoot(area, root)).pipe(
    Effect.tap(() => Effect.sync(() => {
      if (roots.get(keyOf(area, root)) === found) {
        roots.delete(keyOf(area, root))
      }
    })),
    Effect.catch(() => Effect.logWarning("root retirement remains pending", { area, root })),
    Effect.ensuring(Effect.sync(() => {
      found.retirement = undefined
      Deferred.doneUnsafe(completed, Effect.void)
    })),
    Effect.uninterruptible,
  )
  dependencies.dispatch(work)
}
function awaitRetirements<Failure>(book: Book<Failure>): Effect.Effect<void> {
  return Effect.suspend(() => {
    const pending = [...book.roots.values()].flatMap(root => root.retirement === undefined ? [] : [root.retirement])
    return Effect.forEach(pending, Deferred.await, { discard: true })
  })
}
function release<Failure>(book: Book<Failure>, area: string, root: string, count: number) {
  const { roots, closed } = book
  if (count === 0) {
    return
  }
  const found = roots.get(keyOf(area, root))
  if (found === undefined || !Number.isInteger(count) || count < 0 || count > found.pending) {
    throw misuse()
  }
  found.pending -= count
  if (found.pending === 0 && found.phase === "open") {
    // This synchronous transition excludes a final retain before asynchronous cleanup starts.
    found.phase = "retiring"
    if (!closed) {
      settle(book, area, root, found)
    }
  }
}
function lease<Failure>(book: Book<Failure>, area: string, root: string, found: Root): Lease {
  const { roots, closed } = book
  if (closed || found.phase !== "open" || roots.get(keyOf(area, root)) !== found) {
    throw misuse()
  }
  found.pending += 1
  found.leases += 1
  let released = false
  return Object.freeze({
    identity: found.identity,
    retain: () => {
      if (released) {
        throw misuse()
      }
      return lease(book, area, root, found)
    },
    release: () => {
      if (!released) {
        released = true
        found.leases -= 1
        release(book, area, root, 1)
      }
    },
  })
}
function open<Failure>(book: Book<Failure>, area: string, root: string) {
  return Effect.gen(function* () {
    if (book.closed) {
      throw misuse()
    }
    yield* Deferred.await(ready(book, area))
    for (const found of book.roots.values()) {
      // Owned cleanup must not make another root await an unrelated plugin's writer.
      if (found.area === area && found.phase === "retiring") {
        settle(book, area, found.id, found)
      }
    }
    return lease(book, area, root, find(book, area, root))
  })
}
type Change = { readonly appended?: number; readonly restored?: number; readonly plugins?: readonly string[] }
function hold<Failure>(book: Book<Failure>, area: string, root: string, input: { readonly count: number; readonly change?: Change }) {
  const { count, change } = input
  if (!Number.isInteger(count) || count < 0) {
    throw misuse()
  }
  const found = find(book, area, root)
  found.pending += count
  found.total = Math.max(found.total + (change?.appended ?? 0), change?.restored ?? 0)
  for (const plugin of change?.plugins ?? []) {
    found.plugins.add(plugin)
  }
}
function statistics<Failure>(book: Book<Failure>, area: string, root: string) {
  const { roots } = book
  const found = roots.get(keyOf(area, root))
  return { total: found?.total ?? 0, plugins: [...found?.plugins ?? []].toSorted() }
}
function restored<Failure>(book: Book<Failure>, area: string, complete: boolean) {
  let lock = book.restoration.get(area)
  if (lock === undefined) {
    lock = Semaphore.makeUnsafe(1)
    book.restoration.set(area, lock)
  }
  return lock.withPermit(Effect.gen(function* () {
    if (book.closed) {
      throw misuse()
    }
    if (book.restored.has(area)) {
      return
    }
    const { roots, dependencies } = book
    const owner = yield* dependencies.session.exclusiveOwner
    const pending = [...roots.values()].filter((root) => root.area === area && root.pending > 0).map((root) => root.id)
    if (complete) {
      yield* dependencies.grants.recoverRoots(area, pending, owner)
    }
    for (const [key, root] of roots) {
      if (root.area === area && root.pending === 0) {
        roots.delete(key)
      }
    }
    book.restored.add(area)
    const areaReady = ready(book, area)
    yield* Effect.sync(() => Deferred.doneUnsafe(areaReady, Effect.void))
  }))
}

export function createLifetimes<Failure>(dependencies: Dependencies<Failure>) {
  const book: Book<Failure> = { dependencies, roots: new Map(), areas: new Map(), restored: new Set(), restoration: new Map(), closed: false }
  return {
    port: {
      awaitRetirements: awaitRetirements(book),
      snapshot: () => {
        // Durable delivery holds are recovered on restart. Their writer custody is reported by Actions.
        const debts = Object.freeze([...book.roots.values()].filter((root) => root.leases > 0 || root.phase === "retiring")
          .map((root) => Object.freeze({ kind: root.phase === "retiring" ? "root-retirement-pending" : "root-still-running", area: root.area, root: root.id, pending: root.pending })))
        return Object.freeze({ complete: debts.length === 0, settled: debts.length === 0, debts })
      },
      open: (area: string, root: string) => open(book, area, root),
      hold: (area: string, root: string, count: number, change?: Change) => { hold(book, area, root, { count, ...(change === undefined ? {} : { change }) }) },
      release: (area: string, root: string, count: number) => { release(book, area, root, count) },
      statistics: (area: string, root: string) => statistics(book, area, root),
      restored: (area: string, complete: boolean) => restored(book, area, complete),
    },
    close: () => { book.closed = true },
  }
}
