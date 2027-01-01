// TEST-only wrapper: delegate the actual conditional write to the existing SQLite owner.
// The application owner must install this wrapper at its existing PluginStorage port.
import type { PluginStorage } from '@extension-foundation/host'
import type { Json } from '@extension-foundation/core'

type Save = Parameters<PluginStorage['save']>[0]
type SaveResult = Awaited<ReturnType<PluginStorage['save']>>
type Settlement = { readonly kind: 'returned'; readonly result: SaveResult } | { readonly kind: 'threw'; readonly error: unknown }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

const isRecord = (value: Json): value is { readonly [key: string]: Json } =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

// Exact TEST address: area, plugin, opaque data set, state, shared owner, no item.
function isBobAreaLabel(record: Save): boolean {
  if (record.kind !== 'state' || !record.key.endsWith('/')) return false
  try {
    const part = record.key.slice(0, -1).split('/').map(decodeURIComponent)
    if (part.length !== 6 || part[0] !== 'notes' || part[1] !== 'bob/history' || !part[2]
      || part[3] !== 'bob/history/label' || part[4] !== '-' || part[5] !== '-') return false
    const wrapper = record.value
    if (!isRecord(wrapper)) return false
    const value = wrapper['value']
    return value !== undefined && isRecord(value) && value['value'] === 'a'
  } catch { return false }
}

/** Arm once before the edit. Call release exactly once, even when the test fails. */
export function holdBobLabelWrite(storage: PluginStorage) {
  const entered = deferred<void>()
  const release = deferred<void>()
  const settled = deferred<Settlement>()
  let used = false
  let released = false
  const wrapped: PluginStorage = {
    ...storage,
    save: async record => {
      if (used || !isBobAreaLabel(record)) return storage.save(record)
      used = true
      entered.resolve()
      await release.promise
      try {
        const result = await storage.save(record)
        settled.resolve({ kind: 'returned', result })
        return result
      } catch (error) {
        settled.resolve({ kind: 'threw', error })
        throw error
      }
    },
  }
  return {
    storage: wrapped,
    entered: entered.promise,
    settled: settled.promise,
    release: () => { if (released) throw new Error('p41-storage-release-repeated'); released = true; release.resolve() },
    used: () => used,
  }
}
