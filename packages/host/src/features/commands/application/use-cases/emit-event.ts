import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { causeOf } from "../records/cause.ts"
import type { Starting } from "../records/cause.ts"
import type { Neighbours } from "../ports/runtime.ts"
import type { Subject } from "../ports/records.ts"

const EMIT_MILLIS = 5 * 60 * 1_000

export function emitEvent<Ports, Relations, Entry>(
  calls: Starting & { readonly neighbours: Neighbours<Ports, Relations, Entry> },
  area: string,
  event: { readonly name: string; readonly id: string; readonly data: Json; readonly by: Subject },
) {
  const { name, id, data, by } = event
  return Effect.flatMap(causeOf(calls, by, EMIT_MILLIS), (cause) =>
    calls.neighbours.actions.emit(area, { name, id, data }, cause),
  )
}
