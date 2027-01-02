import { Effect } from "effect"
import { joinActivities } from "../../domain/activities.ts"
import type { Activity } from "../../domain/activities.ts"
import type { StorageFailure } from "../ports/neighbours.ts"
import type { Cursor, Filter } from "../ports/store.ts"
import { ask } from "../records/book.ts"
import type { Book } from "../records/book.ts"
import { watchArea } from "./prune.ts"

/** The newest activities that match. */
export function listActivities(
  book: Book,
  filter: Filter,
  limit: number,
): Effect.Effect<{ readonly activities: readonly Activity[]; readonly next?: Cursor; readonly partial: boolean }, StorageFailure> {
  return Effect.gen(function* () {
    yield* watchArea(book, filter.area)
    const page = yield* ask(book, () => book.store.scan(filter, limit))
    return {
      activities: joinActivities(page.lines, (activity) => book.open.has(activity), limit),
      partial: page.partial,
      ...(page.next === undefined ? {} : { next: page.next }),
    }
  })
}
