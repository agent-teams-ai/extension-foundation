import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { inOrder } from "./order.ts"

export interface Conflict {
  readonly target: string
  readonly field?: string
  readonly contributions: readonly string[]
}

export type Picked = ReadonlyMap<string, string>

const chosenKey = (conflict: Omit<Conflict, "contributions">): string =>
  conflict.field === undefined ? conflict.target : `${conflict.target}#${conflict.field}`

/** The replacement of a target: only the chosen one acts, and two without a choice are a conflict. */
export function pickReplacement<T extends { readonly id: string }>(
  candidates: readonly T[],
  picked: Picked,
  target: string,
): { readonly chosen?: T; readonly conflict?: Conflict } {
  const chosen = candidates.find((candidate) => candidate.id === picked.get(target))
  if (chosen !== undefined) {
    return { chosen }
  }
  return candidates.length < 2 ? {} : { conflict: { target, contributions: inOrder(candidates).map(({ id }) => id) } }
}

/** The handler: the owner's own, else the only one, else the chosen one. */
export function pickHandler<T extends { readonly id: string; readonly plugin: string }>(
  candidates: readonly T[],
  picked: Picked,
  target: { readonly id: string; readonly owner: string },
): { readonly chosen?: T; readonly conflict?: Conflict } {
  const own = candidates.filter((candidate) => candidate.plugin === target.owner)
  const pool = own.length > 0 ? own : candidates
  const key = chosenKey({ target: target.id, field: "handle" })
  const chosen = pool.length === 1 ? pool.at(0) : pool.find((candidate) => candidate.id === picked.get(key))
  if (chosen !== undefined) {
    return { chosen }
  }
  return pool.length === 0
    ? {}
    : { conflict: { target: target.id, field: "handle", contributions: inOrder(pool).map(({ id }) => id) } }
}

interface Change {
  readonly id: string
  readonly fields: { readonly [name: string]: Json }
}


/** Per field: equal values apply, different ones keep the original until one contribution is chosen. */
export function applyChanges(
  original: Change,
  changes: readonly Change[],
  picked: Picked,
): { readonly fields: Change["fields"]; readonly conflicts: readonly Conflict[] } {
  const fields = new Map(Object.entries(original.fields))
  const conflicts: Conflict[] = []
  const valuesOf = changes.map((change) => ({ id: change.id, fields: new Map(Object.entries(change.fields)) }))
  const names = new Set(valuesOf.flatMap((change) => [...change.fields.keys()]))
  for (const field of [...names].toSorted()) {
    const setting = inOrder(valuesOf.filter((change) => change.fields.has(field)))
    const values = new Set(setting.map((change) => canonicalJson(change.fields.get(field) ?? null)))
    const chosen = setting.find((change) => change.id === picked.get(chosenKey({ target: original.id, field })))
    const winner = chosen ?? (values.size === 1 ? setting.at(0) : undefined)
    if (winner === undefined) {
      conflicts.push({ target: original.id, field, contributions: setting.map(({ id }) => id) })
    } else {
      fields.set(field, winner.fields.get(field) ?? null)
    }
  }
  return { fields: Object.fromEntries(fields), conflicts }
}
