import type { Effect } from "effect"

/** One registered schedule; admission, identity and background outcome remain with running. */
export interface ScheduledRun {
  readonly every: number
  readonly alive: () => boolean
  readonly run: (activity: string, deadline: number) => Effect.Effect<void>
}
export type Schedule = (run: ScheduledRun) => Effect.Effect<void>
