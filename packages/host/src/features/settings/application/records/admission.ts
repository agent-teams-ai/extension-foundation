import { Clock, Effect } from "effect"
import type { Sources } from "./records.ts"

/** A dispatch deadline, never a claim that a pending adapter call has stopped. */
export const admissionLimit = 10_000
export const authorizeSave = (sources: Sources, plugin: string) => Effect.gen(function* () {
  if (sources.authorize !== undefined) {
    const permitted = yield* Effect.tryPromise({ try: sources.authorize, catch: () => sources.failures.storage(new Error("settings authorization unavailable")) })
    if (!permitted) {return yield* Effect.fail(sources.failures.value(plugin, ["settings not allowed"]))}
  }
  const now = yield* Clock.currentTimeMillis
  return { ...sources, deadline: now + admissionLimit }
})

export const checkAdmission = (sources: Sources) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) => sources.deadline === undefined || now < sources.deadline
    ? Effect.void : Effect.fail(sources.failures.storage(new Error("settings admission expired"))))
