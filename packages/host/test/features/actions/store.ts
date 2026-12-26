import type { PluginStorage, StoredRecord } from "../../../src/features/installations/contracts/storage.ts"

/** An in-memory `PluginStorage` whose writes can be made to fail. */
export interface Store extends PluginStorage {
  readonly records: (kind: string) => readonly StoredRecord[]
  readonly put: (kind: string, key: string, value: StoredRecord["value"]) => void
  down: boolean
}

export const createStore = (): Store => {
  const kept = new Map<string, Map<string, StoredRecord>>()
  const of = (kind: string) => {
    const found = kept.get(kind) ?? new Map<string, StoredRecord>()
    kept.set(kind, found)
    return found
  }
  const writable = () => {
    if (store.down) {
      throw new Error("storage is down")
    }
  }
  const store: Store = {
    down: false,
    records: (kind) => [...of(kind).values()],
    put: (kind, key, value) => void of(kind).set(key, { key, revision: 1, value }),
    read: async (kind, key) => of(kind).get(key),
    list: async (kind, { from, to }) =>
      [...of(kind).values()].filter(({ key }) => key >= from && key < to).toSorted((a, b) => (a.key < b.key ? -1 : 1)),
    save: async ({ kind, key, value, expected }) => {
      writable()
      const current = of(kind).get(key)
      if ((current?.revision ?? "absent") !== expected) {
        return { saved: false }
      }
      const revision = (current?.revision ?? 0) + 1
      of(kind).set(key, structuredClone({ key, revision, value }))
      return { saved: true, revision }
    },
    remove: async (kind, key, expected) => {
      writable()
      return of(kind).get(key)?.revision === expected && of(kind).delete(key)
    },
  }
  return store
}
