import { Effect } from "effect"

const KEPT = 1_000

/** The last entries of each area, oldest first, in memory. */
export function keepRecent<Entry>() {
  const areas = new Map<string, Entry[]>()
  return Object.freeze({
    record: (area: string, entry: Entry) =>
      Effect.sync(() => {
        const entries = areas.get(area) ?? []
        areas.set(area, entries)
        entries.push(entry)
        if (entries.length > KEPT) {
          entries.shift()
        }
      }),
    list: (area: string) => Effect.sync((): readonly Entry[] => [...(areas.get(area) ?? [])]),
  })
}
