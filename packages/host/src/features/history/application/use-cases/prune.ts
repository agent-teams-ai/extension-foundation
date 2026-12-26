import { Clock, Effect } from "effect"
import { ask } from "../records/book.ts"
import type { Book } from "../records/book.ts"

const DAY = 86_400_000
// Activities by age and number; decisions of people have limits of their own.
const limits = [
  { decisions: false, age: 30 * DAY, keep: 10_000 },
  { decisions: true, age: 365 * DAY, keep: 5_000 },
]

const prune = (book: Book, area: string): Effect.Effect<void> =>
  Effect.gen(function* () {
    const found = yield* book.installations.list(area)
    const installed = [...found.items.map(({ key }) => key.plugin), ...found.broken]
    const now = yield* Clock.currentTimeMillis
    for (const { decisions, age, keep } of limits) {
      yield* ask(book, () => book.store.prune({ area, decisions, before: now - age, keep, installed }))
    }
  }).pipe(
    Effect.catchCause(() =>
      book.diagnostics.record(area, { code: "history-prune-failed", activity: book.newId() })),
  )

/** Applies the limits at the first use of an area and then every hour. */
export function watchArea(book: Book, area: string): Effect.Effect<void> {
  return Effect.suspend(() => {
    if (book.areas.has(area)) {
      return Effect.void
    }
    book.areas.add(area)
    const hourly = Effect.forever(prune(book, area).pipe(Effect.andThen(Effect.sleep("1 hour"))))
    return Effect.asVoid(Effect.forkIn(Effect.interruptible(hourly), book.scope))
  })
}
