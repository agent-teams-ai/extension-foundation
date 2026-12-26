import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Report, Running } from "../ports/runtime.ts"
import { stopOne } from "../records/stop-one.ts"

/** Waits for the command of each area and stops its plugins, dependants first. */
export function closeAreas<Ports>(running: Running<Ports>, areas: Iterable<AreaState>) {
  return Effect.gen(function* () {
    const reports: Report[] = []
    for (const state of areas) {
      const stopped = Effect.gen(function* () {
        for (const plugin of [...state.running.keys()].toReversed()) {
          reports.push(yield* stopOne(running, state, plugin))
        }
      })
      yield* state.queue.withPermit(stopped)
    }
    return {
      complete: reports.every((report) => report.complete),
      settled: reports.every((report) => report.settled),
      debts: reports.flatMap((report) => report.debts),
    }
  })
}
