import { freshIdentity } from "../adapters/identity.ts"
import { parseJson } from "../domain/json.ts"
import type { PluginStorage, RecordKind, StoredRecord } from "../contracts/storage.ts"

export interface Kept { readonly revision: number; readonly text: string; readonly condition: string; readonly deleted: boolean }
export const stored = (key: string, kept: Kept): StoredRecord => ({ key, revision: kept.revision, value: parseJson(kept.text) })

export const memoryRows = (backing: { readonly kinds: Map<RecordKind, Map<string, Kept>> }, kind: RecordKind): Map<string, Kept> => {
  const found = backing.kinds.get(kind) ?? new Map<string, Kept>()
  backing.kinds.set(kind, found)
  return found
}

/** Borrowed record access; the original storage factory remains the sole owner of its lifetime and fencing facts. */
export const memoryRecords = (
  records: (kind: RecordKind) => Map<string, Kept>,
  isClosed: () => boolean,
  isFenced: () => boolean,
): Pick<PluginStorage, "read" | "list" | "save" | "remove"> => ({
  read: async (kind, key) => {
    if (isClosed()) {
      throw new Error("storage writer fenced")
    }
    const kept = records(kind).get(key)
    return kept === undefined || kept.deleted ? undefined : stored(key, kept)
  },
  list: async (kind, { from, to }) => [...records(kind)]
    .filter(([key, row]) => !row.deleted && key >= from && key < to)
    .toSorted(([left], [right]) => (left < right ? -1 : 1))
    .map(([key, kept]) => stored(key, kept)),
  save: async ({ kind, key, value, expected }) => {
    if (isFenced()) {
      throw new Error("storage writer fenced")
    }
    const current = records(kind).get(key)
    if ((current === undefined || current.deleted ? "absent" : current.revision) !== expected) {
      return { saved: false }
    }
    const revision = (current?.revision ?? 0) + 1
    records(kind).set(key, { revision, text: JSON.stringify(value), condition: freshIdentity(), deleted: false })
    return { saved: true, revision }
  },
  remove: async (kind, key, expected) => {
    if (isFenced()) {
      throw new Error("storage writer fenced")
    }
    const rows = records(kind)
    const current = rows.get(key)
    if (current === undefined || current.deleted || current.revision !== expected) {
      return false
    }
    rows.set(key, { ...current, revision: current.revision + 1, condition: freshIdentity(), text: "null", deleted: true })
    return true
  },
})
