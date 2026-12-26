import { Effect } from "effect"
import { joinActivities } from "../../domain/activities.ts"
import type { Activity } from "../../domain/activities.ts"
import type { StorageFailure } from "../ports/neighbours.ts"
import type { Filter } from "../ports/store.ts"
import { ask } from "../records/book.ts"
import type { Book } from "../records/book.ts"
import { watchArea } from "./prune.ts"

/** The newest activities that match. */
export function listActivities(
  book: Book,
  filter: Filter,
  limit: number,
): Effect.Effect<readonly Activity[], StorageFailure> {
  return Effect.gen(function* () {
    yield* watchArea(book, filter.area)
    // An activity has up to two lines.
    const lines = yield* ask(book, () => book.store.query(filter, limit * 2))
    return joinActivities(lines, (activity) => book.open.has(activity), limit)
  })
}
