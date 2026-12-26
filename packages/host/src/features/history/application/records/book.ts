import type { Json } from "@extension-foundation/core"
import { Effect, Fiber } from "effect"
import type { Scope } from "effect"
import type { Line } from "../../domain/lines.ts"
import type { Diagnostics, Failures, Installed, StorageFailure } from "../ports/neighbours.ts"
import type { HistoryStore } from "../ports/store.ts"

const answerWait = "5 seconds"

/** An activity that has started and not finished in this process. */
export interface Open {
  readonly area: string
  readonly target: string
  readonly outer?: string
  readonly plugin?: string
  readonly done: Json[]
}
export interface Waiting {
  readonly line: Line
  readonly fiber: Fiber.Fiber<void>
}
export interface Book {
  readonly store: HistoryStore
  readonly installations: Installed
  readonly diagnostics: Diagnostics
  readonly failures: Failures
  readonly newId: () => string
  readonly idOf: (text: string) => string
  /** Retries and pruning live here. */
  readonly scope: Scope.Scope
  readonly open: Map<string, Open>
  /** Lines that are not stored yet, oldest first. */
  readonly waiting: Map<string, Waiting>
  readonly areas: Set<string>
}

/**
 * One call of the store, which has 5 s to answer. Interruptible even where the caller is not,
 * so that a store that hangs cannot hold a closing Host.
 */
export const ask = <A>(book: Book, run: () => Promise<A>): Effect.Effect<A, StorageFailure> =>
  Effect.interruptible(
    Effect.tryPromise({ try: run, catch: (cause) => cause }).pipe(
      Effect.timeout(answerWait),
      Effect.mapError(book.failures.storage),
    ),
  )

export const append = (book: Book, line: Line): Effect.Effect<void, StorageFailure> =>
  ask(book, () => book.store.append(line))

/**
 * The same, for a line that has to be tried also while its caller is interrupted: an interrupted
 * fiber would leave the interruptible part at once, so another fiber asks the store.
 */
export const appendAnyway = (book: Book, line: Line): Effect.Effect<void, StorageFailure> =>
  Effect.uninterruptible(Effect.flatMap(Effect.forkDetach(append(book, line)), Fiber.join))
