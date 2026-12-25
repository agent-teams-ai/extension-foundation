const limit = 1000

export interface Limited<T> {
  readonly complete: boolean
  readonly items: readonly T[]
}

export const answer = <T>(items: readonly T[]): Limited<T> =>
  Object.freeze({ complete: items.length <= limit, items: Object.freeze(items.slice(0, limit)) })

export const compare = (left: string, right: string): number => {
  if (left === right) {
    return 0
  }
  return left < right ? -1 : 1
}

interface Ordered {
  readonly from: string
  readonly to: string
  readonly kind?: string
  readonly contribution?: string
}

export const compareLinks = (left: Ordered, right: Ordered): number =>
  compare(left.from, right.from) ||
  compare(left.to, right.to) ||
  compare(left.kind ?? "", right.kind ?? "") ||
  compare(left.contribution ?? "", right.contribution ?? "")

/**
 * The cause of every stopped node is its requirement on a shortest chain to the removed one.
 * `stopped` is ordered nearest first, so every nearer node is known when a node is reached.
 */
export const causes = (
  removed: string,
  stopped: readonly string[],
  requirements: ReadonlyMap<string, readonly string[]>,
): ReadonlyMap<string, string> => {
  const distances = new Map([[removed, 0]])
  const because = new Map<string, string>()
  for (const id of stopped) {
    let cause = ""
    let nearest = Number.POSITIVE_INFINITY
    for (const required of requirements.get(id) ?? []) {
      const distance = distances.get(required)
      if (distance !== undefined && (distance < nearest || (distance === nearest && required < cause))) {
        cause = required
        nearest = distance
      }
    }
    distances.set(id, nearest + 1)
    because.set(id, cause)
  }
  return because
}
