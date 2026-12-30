import { Effect } from "effect"
import type { RootLease, RootLifetime } from "../../../src/features/root-lifetime/contracts/lifetime.ts"

/** Only roots acquired by this neighbour are owned here; supplied invocation leases have their own test owner. */
export function rootFixture(): RootLifetime {
  const roots = new Map<string, { readonly area: string; readonly root: string; readonly identity: object; pending: number }>()
  const unrestored = new Set<string>()
  const entry = (area: string, root: string) => {
    const key = JSON.stringify([area, root])
    let value = roots.get(key)
    if (value === undefined) { value = { area, root, identity: Object.freeze({}), pending: 0 }; roots.set(key, value) }
    return value
  }
  const acquire = (area: string, root: string): RootLease => {
    const value = entry(area, root)
    value.pending += 1
    let released = false
    return { identity: value.identity,
      retain: () => { if (released) throw new Error("test-root-closed"); return acquire(area, root) },
      release: () => { if (!released) { released = true; value.pending -= 1 } },
    }
  }
  return {
    awaitRetirements: Effect.void,
    open: (area, root) => Effect.sync(() => acquire(area, root)),
    hold: (area, root, count) => { entry(area, root).pending += count },
    release: (area, root, count) => { const value = entry(area, root); if (count > value.pending) throw new Error("test-root-underflow"); value.pending -= count },
    statistics: (area, root) => ({ total: entry(area, root).pending, plugins: [] }),
    restored: (area, complete) => Effect.sync(() => { if (complete) unrestored.delete(area); else unrestored.add(area) }),
    snapshot: () => {
      const debts = [...roots.values()].filter(value => value.pending > 0).map(({ area, root, pending }) => ({ kind: "root-work", area, root, pending }))
      for (const area of unrestored) debts.push({ kind: "root-restore-unestablished", area, root: "", pending: 0 })
      return { complete: debts.length === 0, settled: debts.length === 0, debts }
    },
  }
}
