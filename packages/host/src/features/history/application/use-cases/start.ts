import { Clock, Effect } from "effect"
import { startedLine } from "../../domain/lines.ts"
import type { Start } from "../../domain/lines.ts"
import type { StorageFailure } from "../ports/neighbours.ts"
import { append } from "../records/book.ts"
import type { Book } from "../records/book.ts"
import { watchArea } from "./prune.ts"

/** Stores "started"; the activity is open only once that line is stored. */
export function start(book: Book, given: Start): Effect.Effect<void, StorageFailure> {
  return Effect.gen(function* () {
    yield* watchArea(book, given.area)
    const at = yield* Clock.currentTimeMillis
    yield* append(book, startedLine(book.newId(), at, given))
    const { area, activity, target, outer, caller } = given
    book.open.set(activity, {
      area,
      target,
      done: [],
      ...(outer === undefined ? {} : { outer }),
      ...(caller === undefined ? {} : { plugin: caller.plugin }),
    })
  })
}
