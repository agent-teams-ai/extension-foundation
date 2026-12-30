import { freshIdentity } from "../adapters/identity.ts"
import { memoryRecords, memoryRows, stored } from "./memory-records.ts"
import type { Kept } from "./memory-records.ts"
import type { PluginStorage, RecordKind } from "../contracts/storage.ts"

export interface MemoryStorageBacking { readonly kinds: Map<RecordKind, Map<string, Kept>>; owner?: string }
export const createMemoryStorageBacking = (): MemoryStorageBacking => ({ kinds: new Map() })

/** JSON copies and permanent revision tombstones. A shared backing admits one installation writer. */
export function createMemoryStorage(backing = createMemoryStorageBacking()): PluginStorage {
  let claimed: string | undefined
  let closed = false
  const records = (kind: RecordKind): Map<string, Kept> => memoryRows(backing, kind)
  const owns = (owner: string): boolean => owner === claimed && owner === backing.owner
  return Object.freeze({
    installationSlots: {
      session: async () => {
        if (claimed === undefined || !owns(claimed) || closed) {
          throw new Error("installation writer fenced")
        }
        return { owner: claimed, exclusive: true }
      },
      claim: async () => {
        if (closed) {
          throw new Error("installation writer fenced")
        }
        if (claimed !== undefined) {
          throw new Error("installation writer already open")
        }
        if (backing.owner !== undefined) {
          throw new Error("installation writer already open")
        }
        claimed = freshIdentity()
        backing.owner = claimed
        for (const [key, row] of records("installation")) {
          records("installation").set(key, { ...row, condition: freshIdentity() })
        }
        return claimed
      },
      release: async (owner) => { if (owns(owner)) { delete backing.owner; closed = true } },
      observe: async (key, owner, vacant) => {
        if (!owns(owner)) {
          throw new Error("installation writer fenced")
        }
        const rows = records("installation")
        let kept = rows.get(key)
        if (kept === undefined) {
          kept = { revision: 0, text: JSON.stringify(vacant), condition: freshIdentity(), deleted: false }
          rows.set(key, kept)
        }
        return { ...stored(key, kept), condition: kept.condition }
      },
      compare: async ({ key, owner, condition, value }) => {
        const rows = records("installation")
        const current = rows.get(key)
        if (!owns(owner) || current?.condition !== condition || current.deleted) {
          return { saved: false }
        }
        const next = { revision: current.revision + 1, text: JSON.stringify(value), condition: freshIdentity(), deleted: false }
        rows.set(key, next)
        return { saved: true, revision: next.revision, condition: next.condition }
      },
    },
    ...memoryRecords(records, () => closed, () => closed || (backing.owner !== undefined && backing.owner !== claimed)),
  } satisfies PluginStorage)
}
