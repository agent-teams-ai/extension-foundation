import { Effect } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseQuestion, questionRecord } from "../../domain/merge.ts"
import type { StoredQuestion } from "../../domain/merge.ts"
import type { Failures, StorageFailure } from "../ports/failures.ts"
import type { Grants, History, Rights } from "../ports/neighbours.ts"
import type { Storage, StoredRecord } from "../ports/storage.ts"
import { retainWrite } from "./writes.ts"
import type { Writes } from "./writes.ts"

export interface Env {
  readonly writing: Writes
  readonly session: { readonly exclusiveOwner: Effect.Effect<string, StorageFailure> }
  readonly recovered: Set<string>
  /** Completed authoritative mutations, including partial multi-record work. */
  writes: number
  readonly storage: Storage
  readonly failures: Failures
  readonly grants: Grants
  readonly history: History
  readonly rights: Rights
  /** Plugins that were refused a question, by record prefix. */
  readonly limited: Set<string>
}
export interface Held {
  readonly record: StoredRecord
  readonly question: StoredQuestion
}

export const prefixOf = (...parts: readonly string[]): string => recordKey(...parts)
export const rangeOf = (...parts: readonly string[]) => prefixRange(recordKey(...parts))

export const call = <A>(env: Env, run: () => Promise<A>): Effect.Effect<A, StorageFailure> =>
  Effect.tryPromise({ try: run, catch: env.failures.storage })

const parsed = (env: Env, record: StoredRecord): Effect.Effect<Held, StorageFailure> => {
  const question = parseQuestion(record.value)
  return question === undefined
    ? Effect.fail(env.failures.storage(new Error(`corrupt questions record ${record.key}`)))
    : Effect.succeed({ record, question })
}

export const readQuestion = (env: Env, key: string): Effect.Effect<Held | undefined, StorageFailure> =>
  Effect.flatMap(
    call(env, () => env.storage.read("questions", key)),
    (record) => (record === undefined ? Effect.succeed(void 0) : parsed(env, record)),
  )

export const listRaw = (env: Env, ...parts: readonly string[]) =>
  call(env, () => env.storage.list("questions", rangeOf(...parts)))

/** A corrupt record is left out, so that it does not block the other questions of the area. */
export const listQuestions = (env: Env, ...parts: readonly string[]) =>
  Effect.flatMap(listRaw(env, ...parts), (records) =>
    Effect.map(
      Effect.forEach(records, (record) =>
        parsed(env, record).pipe(
          Effect.map((held) => [held]),
          Effect.catchTag("StorageFailed", () =>
            Effect.as(Effect.logWarning("corrupt question left out", { key: record.key }), [])),
        )),
      (held) => held.flat(),
    ))

/** `false` for a lost race. What is written must be what a later read accepts. */
export const saveQuestion = (env: Env, key: string, question: StoredQuestion, expected: number | "absent") => {
  const value = questionRecord(question)
  return value === undefined
    ? Effect.fail(env.failures.storage(new Error("invalid question")))
    : Effect.map(
        write(env, key, () => env.storage.save({ kind: "questions", key, value, expected }), (result) => result.saved),
        (result) => result.saved ? result.revision : false,
      )
}

export const removeQuestion = (env: Env, key: string, expected: number) =>
  write(env, key, () => env.storage.remove("questions", key, expected), (removed) => removed)

const write = <A>(env: Env, key: string, run: () => Promise<A>, completed: (value: A) => boolean) =>
  call(env, () => retainWrite({ writes: env.writing, key, run, failed: env.failures.storage,
    completed: (value) => { const changed = completed(value); if (changed) {env.writes += 1;} return changed },
  })).pipe(Effect.catch((failure) => { env.writing.failed.delete(key); return Effect.fail(failure) }))
