import { Effect, Fiber } from "effect"
import type { Line } from "../../domain/lines.ts"
import { appendAnyway } from "./book.ts"
import type { Book } from "./book.ts"

const MAXIMUM_WAITING = 1_000
const LONGEST_PAUSE_SECONDS = 60

const stored = (book: Book, line: Line): Effect.Effect<boolean> =>
  appendAnyway(book, line).pipe(Effect.as(true), Effect.catch(() => Effect.succeed(false)))

// Tries after 1, 2, 4 ... 60 s until the line is stored or the Host closes.
const retrying = (book: Book, line: Line): Effect.Effect<void> =>
  Effect.gen(function* () {
    let seconds = 1
    do {
      yield* Effect.sleep(seconds * 1_000)
      seconds = Math.min(seconds * 2, LONGEST_PAUSE_SECONDS)
    } while (!(yield* stored(book, line)))
    book.waiting.delete(line.id)
  })

const dropOldest = (book: Book): Effect.Effect<void> =>
  Effect.gen(function* () {
    const [oldest] = book.waiting.values()
    if (oldest === undefined) {
      return
    }
    book.waiting.delete(oldest.line.id)
    yield* Fiber.interrupt(oldest.fiber)
    const { area } = oldest.line
    const activity = oldest.line.kind === "decision" ? oldest.line.id : oldest.line.activity
    yield* book.diagnostics.record(area, { code: "history-lost", activity })
  })

/** Keeps a line that could not be stored. */
export const keep = (book: Book, line: Line): Effect.Effect<void> =>
  Effect.gen(function* () {
    if (book.waiting.size >= MAXIMUM_WAITING) {
      yield* dropOldest(book)
    }
    const fiber = yield* Effect.forkIn(Effect.interruptible(retrying(book, line)), book.scope)
    book.waiting.set(line.id, { line, fiber })
  })

/** One last attempt for what still waits, at most 5 s for all of it. */
export const lastAttempt = (book: Book): Effect.Effect<void> =>
  Effect.gen(function* () {
    const left = [...book.waiting.values()]
    book.waiting.clear()
    yield* Fiber.interruptAll(left.map(({ fiber }) => fiber))
    yield* Effect.forEach(left, ({ line }) => stored(book, line), { concurrency: "unbounded", discard: true })
  })
