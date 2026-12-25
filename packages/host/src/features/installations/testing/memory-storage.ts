import { parseJson } from "../domain/json.ts"
import type { PluginStorage, RecordKind, StoredRecord } from "../contracts/storage.ts"

interface Kept {
  readonly revision: number
  readonly text: string
}

const stored = (key: string, kept: Kept): StoredRecord => ({
  key,
  revision: kept.revision,
  value: parseJson(kept.text),
})

/** Storage that keeps records in memory as JSON text, so that no caller shares an object with it. */
export function createMemoryStorage(): PluginStorage {
  const kinds = new Map<RecordKind, Map<string, Kept>>()
  const records = (kind: RecordKind): Map<string, Kept> => {
    const found = kinds.get(kind) ?? new Map<string, Kept>()
    kinds.set(kind, found)
    return found
  }
  return Object.freeze({
    read: async (kind, key) => {
      const kept = records(kind).get(key)
      return kept === undefined ? undefined : stored(key, kept)
    },
    // Keys are ASCII, so the default string order is the byte order.
    list: async (kind, { from, to }) =>
      [...records(kind)]
        .filter(([key]) => key >= from && key < to)
        .toSorted(([left], [right]) => (left < right ? -1 : 1))
        .map(([key, kept]) => stored(key, kept)),
    save: async ({ kind, key, value, expected }) => {
      const current = records(kind).get(key)
      if ((current?.revision ?? "absent") !== expected) {
        return { saved: false }
      }
      const revision = (current?.revision ?? 0) + 1
      records(kind).set(key, { revision, text: JSON.stringify(value) })
      return { saved: true, revision }
    },
    remove: async (kind, key, expected) => records(kind).get(key)?.revision === expected && records(kind).delete(key),
  } satisfies PluginStorage)
}
