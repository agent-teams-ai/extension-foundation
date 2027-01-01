import { Effect } from "effect"
import { manages, requirePerson } from "./guard.ts"
import type { Guarding } from "./guard.ts"
import type { Subject } from "../ports/records.ts"

/** Invoked by settings only after installation custody and snapshot validation have finished waiting. */
export const settingsAuthorization = (guarding: Guarding, area: string, by: Subject, shared: boolean) =>
  () => Effect.runPromise(Effect.andThen(requirePerson(guarding, by),
    shared ? manages(guarding, area, by) : Effect.succeed(true)))
