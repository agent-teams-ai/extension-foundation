const byId = (left: { readonly id: string }, right: { readonly id: string }): number =>
  left.id < right.id ? -1 : left.id > right.id ? 1 : 0

/** The chosen IDs first, in the chosen order, then the rest by full ID. Unknown IDs are skipped. */
export function inOrder<T extends { readonly id: string }>(
  entries: readonly T[],
  chosen: readonly string[] = [],
): readonly T[] {
  const rest = entries.toSorted(byId)
  const first: T[] = []
  for (const id of new Set(chosen)) {
    const found = rest.findIndex((entry) => entry.id === id)
    if (found >= 0) {
      first.push(...rest.splice(found, 1))
    }
  }
  return [...first, ...rest]
}
