import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { causeOf } from "../records/cause.ts"
import type { Starting } from "../records/cause.ts"
import type { Cause, Neighbours } from "../ports/runtime.ts"
import type { Subject } from "../ports/records.ts"

const CALL_MILLIS = 10_000

export function callOperation<Ports, Relations, Entry>(
  calls: Starting & { readonly neighbours: Neighbours<Ports, Relations, Entry> },
  area: string,
  request: { readonly target: string; readonly input: Json; readonly by: Subject; readonly open?: Cause["open"]; readonly expected?: { readonly input: string; readonly output: string } },
) {
  const { target, input, by, open, expected } = request
  return Effect.flatMap(causeOf(calls, by, CALL_MILLIS), (cause) =>
    calls.neighbours.calls.call({ area, target, input, cause: open === undefined ? cause : { ...cause, open } }, expected),
  )
}
