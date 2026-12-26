import { Clock, Effect } from "effect"
import type { Subject } from "../ports/records.ts"

export interface Starting {
  readonly newActivity: () => string
}

/** A new first cause, `millis` long, started by `subject`. */
export const causeOf = (starting: Starting, subject: Subject, millis: number) =>
  Effect.map(Clock.currentTimeMillis, (now) => {
    const activity = starting.newActivity()
    return { activity, root: activity, depth: 0, deadline: now + millis, subject }
  })
