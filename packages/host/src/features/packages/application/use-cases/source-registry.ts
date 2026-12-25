import type { Source } from "../ports/sources.ts"

/** The sources by name. A name may be used once, so the built-in sources cannot be replaced. */
export const sourceRegistry = (sources: readonly Source[]): ReadonlyMap<string, Source> => {
  const registry = new Map<string, Source>()
  for (const source of sources) {
    if (registry.has(source.name)) {
      throw new TypeError(`two package sources are named "${source.name}"`)
    }
    registry.set(source.name, source)
  }
  return registry
}
