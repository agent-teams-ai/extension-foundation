import { Clock, Effect } from "effect"
import { decisionLine, onceOnly } from "../../domain/lines.ts"
import type { Decided } from "../../domain/lines.ts"
import type { StorageFailure } from "../ports/neighbours.ts"
import { append } from "../records/book.ts"
import type { Book } from "../records/book.ts"
import { watchArea } from "./prune.ts"

/** A decision of a person; the caller refuses its change when this cannot be stored. */
export function decided(book: Book, given: Decided): Effect.Effect<void, StorageFailure> {
  return Effect.gen(function* () {
    yield* watchArea(book, given.area)
    const at = yield* Clock.currentTimeMillis
    const content = onceOnly(given)
    const id = content === undefined ? book.newId() : book.idOf(content)
    yield* append(book, decisionLine(id, at, given))
  })
}
