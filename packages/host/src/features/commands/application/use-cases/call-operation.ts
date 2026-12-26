import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { causeOf } from "../records/cause.ts"
import type { Starting } from "../records/cause.ts"
import type { Neighbours } from "../ports/runtime.ts"
import type { Subject } from "../ports/records.ts"

const CALL_MILLIS = 10_000

export function callOperation<Ports, Relations, Entry>(
  calls: Starting & { readonly neighbours: Neighbours<Ports, Relations, Entry> },
  area: string,
  request: { readonly target: string; readonly input: Json; readonly by: Subject },
) {
  return Effect.flatMap(causeOf(calls, request.by, CALL_MILLIS), (cause) =>
    calls.neighbours.calls.call({ area, target: request.target, input: request.input, cause }),
  )
}
