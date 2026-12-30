import { Effect } from "effect"
import { cleanupOwner } from "./cleanup.ts"
import type { Owner } from "./cleanup.ts"
import { abandon } from "./intent.ts"
import { loadRecord } from "./records.ts"
import type { Sources } from "./records.ts"

/** A restart can invalidate an unfinished publisher, but cannot infer that its put did not happen. */
export const recoverOwner = (sources: Sources, at: Owner) =>
  Effect.gen(function* () {
    const current = yield* loadRecord(sources, at.key, at.owner)
    const pending = current.record.pending
    if (pending !== undefined && !sources.active.has(pending.id)) {yield* abandon(sources, at, pending.id)}
    yield* cleanupOwner(sources, at)
  }).pipe(Effect.catchCause(() => Effect.logWarning("secret recovery remains pending")))
