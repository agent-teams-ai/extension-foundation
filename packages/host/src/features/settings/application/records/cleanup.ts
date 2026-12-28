import { Effect } from "effect"
import type { SettingsRecord } from "../../domain/values.ts"
import type { PluginKey } from "../ports/neighbours.ts"
import { inSecrets, keyOf, loadRecord, writeRecord } from "./records.ts"
import type { Loaded, Sources } from "./records.ts"

export interface Owner { readonly key: PluginKey; readonly owner: string }
export const cleanupCapacity = 128
export type Retired = NonNullable<SettingsRecord["retired"]>[number]

/** A pending put is never mistaken for an already acknowledged put. */
export const retire = (record: SettingsRecord, extra: readonly Retired[]): Retired[] => {
  const refs = new Map((record.retired ?? []).map((entry) => [entry.ref, entry]))
  for (const entry of extra) {
    const previous = refs.get(entry.ref)
    refs.set(entry.ref, { ref: entry.ref, settled: entry.settled && previous?.settled !== false })
  }
  return [...refs.values()]
}

/** Follow only our acknowledged revision chain. A conflict never authorizes a retry against another writer's data. */
export const cleanupSnapshot = (sources: Sources, at: Owner, initial: Loaded) =>
  Effect.gen(function* () {
    let current = initial
    for (let count = 0; count < cleanupCapacity; count += 1) {
      const entry = current.record.retired?.at(0)
      if (entry === undefined) {return current}
      const held = [
        ...Object.values(current.record.secrets).map(({ ref }) => ref),
        ...(current.record.pending?.refs ?? []),
      ]
      if (held.includes(entry.ref)) {
        return yield* Effect.fail(sources.failures.storage(new Error("a retired secret is still held")))
      }
      yield* inSecrets(sources, "remove", () => sources.secrets.remove(entry.ref, entry.settled ? "settled" : undefined))
      const record = { ...current.record, retired: current.record.retired?.filter(({ ref }) => ref !== entry.ref) ?? [] }
      const saved = yield* writeRecord(sources, { key: keyOf(at.key, at.owner), revision: current.revision, record })
      if (!saved.saved) {return yield* Effect.fail(sources.failures.value(at.key.plugin, ["settings changed"]))}
      current = { revision: saved.revision, record }
    }
    if ((current.record.retired?.length ?? 0) > 0) {
      return yield* Effect.fail(sources.failures.storage(new Error("secret cleanup keeps changing")))
    }
    return current
  })

export const cleanupOwner = (sources: Sources, at: Owner) =>
  loadRecord(sources, at.key, at.owner).pipe(
    Effect.flatMap((current) => cleanupSnapshot(sources, at, current)),
    Effect.asVoid,
    Effect.catchTag("InvalidValue", () =>
      Effect.fail(sources.failures.storage(new Error("settings changed during cleanup")))),
  )

export const cleanupQuietly = (sources: Sources, at: Owner) =>
  cleanupOwner(sources, at).pipe(
    Effect.catchCause(() => Effect.logWarning("secret cleanup remains pending")),
  )
