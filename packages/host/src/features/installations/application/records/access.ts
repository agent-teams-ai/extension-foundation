import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Failures, StorageFailure } from "../ports/failures.ts"
import type { RecordKind, Storage, StoredRecord } from "../ports/storage.ts"

export interface Records {
  readonly storage: Storage
  readonly failures: Failures
}

const call = <A>(records: Records, run: () => Promise<A>): Effect.Effect<A, StorageFailure> =>
  Effect.tryPromise({ try: run, catch: records.failures.storage })

export const readRecord = (records: Records, kind: RecordKind, key: string) =>
  call(records, () => records.storage.read(kind, key))

export const listRecords = (
  records: Records,
  kind: RecordKind,
  range: { readonly from: string; readonly to: string },
) => call(records, () => records.storage.list(kind, range))

export const saveRecord = (records: Records, record: Parameters<Storage["save"]>[0]) =>
  call(records, () => records.storage.save(record))

export const removeRecord = (
  records: Records,
  kind: RecordKind,
  stored: { readonly key: string; readonly revision: number },
) => call(records, () => records.storage.remove(kind, stored.key, stored.revision))

export const corruptRecord = (records: Records, kind: RecordKind, key: string): StorageFailure =>
  records.failures.storage(new Error(`corrupt ${kind} record ${key}`))

/** The record with its parsed value; a corrupt one fails and stays as it is. */
export const readParsed = <T>(
  records: Records,
  at: { readonly kind: RecordKind; readonly key: string },
  parse: (value: Json) => T | undefined,
): Effect.Effect<(StoredRecord & { readonly parsed: T }) | undefined, StorageFailure> =>
  Effect.flatMap(readRecord(records, at.kind, at.key), (stored) => {
    if (stored === undefined) {
      return Effect.succeed(void 0)
    }
    const parsed = parse(stored.value)
    return parsed === undefined
      ? Effect.fail(corruptRecord(records, at.kind, at.key))
      : Effect.succeed({ ...stored, parsed })
  })
