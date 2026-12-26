import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { finishedLine, MAXIMUM_DONE, step } from "../../domain/lines.ts"
import type { Outcome } from "../../domain/lines.ts"
import { appendAnyway } from "../records/book.ts"
import type { Book, Open } from "../records/book.ts"
import { keep } from "../records/waiting.ts"

// Only a capability says which objects it changed; an operation and background work say nothing.
const changedSomething = ({ code, objects, unknownObjects }: Outcome): boolean =>
  code === "done" && (objects !== undefined || unknownObjects === true)

const collect = (book: Book, entry: Open, outcome: Outcome): void => {
  if (changedSomething(outcome) && entry.done.length < MAXIMUM_DONE) {
    entry.done.push(step(entry.target, outcome.objects ?? []))
  }
  const outer = entry.outer === undefined ? undefined : book.open.get(entry.outer)
  outer?.done.push(...entry.done.slice(0, MAXIMUM_DONE - outer.done.length))
}

/** Never fails: a "finished" that cannot be stored is kept and tried again. */
export function finish(
  book: Book,
  activity: string,
  outcome: Outcome,
): Effect.Effect<{ readonly done: readonly Json[] }> {
  return Effect.gen(function* () {
    const entry = book.open.get(activity)
    if (entry === undefined) {
      return { done: [] }
    }
    book.open.delete(activity)
    collect(book, entry, outcome)
    const at = yield* Clock.currentTimeMillis
    const line = finishedLine(book.newId(), at, { ...entry, activity }, outcome)
    yield* appendAnyway(book, line).pipe(Effect.catch(() => keep(book, line)))
    return { done: entry.done }
  })
}
