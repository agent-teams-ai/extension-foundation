import type { Json } from "@extension-foundation/core"
import { objectOf } from "./touched.ts"
import type { ObjectRef, ObjectSpec } from "./touched.ts"

export interface Row {
  readonly value: Json
  readonly object: ObjectRef
}

/** The rows whose object can be read; the access port judges each of these. */
export const readableRows = (returns: ObjectSpec, rows: readonly Json[]): readonly Row[] =>
  rows.flatMap((value) => {
    const found = objectOf(returns, value)
    return found === undefined ? [] : [{ value, object: { type: found.type, id: found.id } }]
  })

/** The answer without the rows that are not for this caller; untouched when all of them are. */
export function visibleAnswer(
  output: Json,
  total: number,
  rows: readonly Row[],
  seen: readonly boolean[],
): Json {
  const visible = rows.filter((_row, index) => seen.at(index) === true).map((row) => row.value)
  return visible.length === total ? output : { complete: false, visible }
}
