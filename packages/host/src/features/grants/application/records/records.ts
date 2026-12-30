import { Effect } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { grantRecord, parseGrantList } from "../../domain/grant-list.ts"
import type { GrantList, StoredGrant } from "../../domain/grant-list.ts"
import type { Failures, StorageFailure } from "../ports/failures.ts"
import type { PluginKey } from "../ports/grant.ts"
import type { Storage, StoredRecord } from "../ports/storage.ts"
import { retainWrite } from "./writes.ts"
import type { Writes } from "./writes.ts"

/** The storage and the session grants, which are kept in memory only, by record key. */
export interface Env {
  readonly writing: Writes
  /** Authority record locations, not a second owner of root lifetime. */
  readonly roots: Map<string, Set<string>>
  writes: number
  readonly storage: Storage
  readonly failures: Failures
  readonly session: Map<string, readonly StoredGrant[]>
  /** Changes of the session grants, so that the revision of a plugin grows with them too. */
  changes: number
}
export interface Held {
  readonly record: StoredRecord | undefined
  readonly list: GrantList
  readonly session: readonly StoredGrant[]
}

const ATTEMPTS = 16

export const grantKey = ({ area, plugin }: PluginKey): string => recordKey(area, plugin)
export const areaRange = (area: string) => prefixRange(recordKey(area))

export const call = <A>(env: Env, run: () => Promise<A>): Effect.Effect<A, StorageFailure> =>
  Effect.tryPromise({ try: run, catch: env.failures.storage })

/** A corrupt record never reads as "no grants": a stored "no" would be lost. */
export const parsedList = (env: Env, record: StoredRecord): Effect.Effect<GrantList, StorageFailure> => {
  const list = parseGrantList(record.value)
  return list === undefined
    ? Effect.fail(env.failures.storage(new Error(`corrupt grants record ${record.key}`)))
    : Effect.succeed(list)
}

export const readHeld = (env: Env, key: string): Effect.Effect<Held, StorageFailure> =>
  Effect.gen(function* () {
    const record = yield* call(env, () => env.storage.read("grants", key))
    const list = record === undefined ? { grants: [], trusted: [], added: [] } : yield* parsedList(env, record)
    return { record, list, session: env.session.get(key) ?? [] }
  })

const keepSession = (env: Env, key: string, before: readonly StoredGrant[], after: readonly StoredGrant[]): void => {
  const same = before.length === after.length && before.every((grant, at) => grant === after.at(at))
  if (same) {
    return
  }
  env.changes += 1
  env.writing.invalidated(key)
  if (after.length === 0) {
    env.session.delete(key)
  } else {
    env.session.set(key, Object.freeze(after))
  }
}

export interface Next<A> {
  readonly list: GrantList
  readonly session: readonly StoredGrant[]
  readonly result: A
  /** Admission still confirms the expected durable revision when the stored value is unchanged. */
  readonly confirm?: true
}

const unchanged = (before: GrantList, after: GrantList): boolean => JSON.stringify(before) === JSON.stringify(after)

/** Reads, changes and saves with the revision; a lost race is tried again. Session grants change only after the save. */
export function change<A, E>(
  env: Env,
  key: string,
  next: (held: Held) => Effect.Effect<Next<A>, E>,
): Effect.Effect<A, E | StorageFailure> {
  return Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const held = yield* readHeld(env, key)
      const made = yield* next(held)
      if (made.confirm === true || !unchanged(held.list, made.list)) {
        const value = grantRecord(made.list)
        if (value === undefined) {
          return yield* env.failures.storage(new Error("invalid grants"))
        }
        const expected = held.record?.revision ?? "absent"
        const saved = yield* write(env, key, () => env.storage.save({ kind: "grants", key, value, expected }), (result) => result.saved)
        if (!saved.saved) {
          continue
        }
        env.writes += 1
      }
      keepSession(env, key, held.session, made.session)
      return made.result
    }
    return yield* env.failures.storage(new Error(`grants record ${key} keeps changing`))
  })
}

export const write = <A>(env: Env, key: string, run: () => Promise<A>, completed: (value: A) => boolean) =>
  call(env, () => retainWrite({ writes: env.writing, key, run, failed: env.failures.storage,
    completed: (value) => { const changed = completed(value); if (changed) {env.writes += 1;} return changed },
  })).pipe(Effect.catch((failure) => { env.writing.failed.delete(key); return Effect.fail(failure) }))

export const rememberRoot = (env: Env, area: string, root: string, key: string): void => {
  const identity = JSON.stringify([area, root])
  const keys = env.roots.get(identity) ?? new Set<string>()
  keys.add(key)
  env.roots.set(identity, keys)
}
