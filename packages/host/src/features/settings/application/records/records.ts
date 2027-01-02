import type { Custody } from "../ports/custody.ts"
import type { ManifestSetting } from "@extension-foundation/core"
import { Effect } from "effect"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { emptyRecord, entryOf, fitting, ownerOf, parseRecord } from "../../domain/values.ts"
import type { SettingsRecord } from "../../domain/values.ts"
import type { Failures, Installations, ReuseArchive, PluginKey, StorageFailure, Subject } from "../ports/neighbours.ts"
import type { Secrets, Storage, StoredRecord } from "../ports/storage.ts"

export interface Sources {
  readonly deadline?: number
  readonly custody: Custody
  readonly authorize?: () => Promise<boolean>
  readonly archive: ReuseArchive
  readonly storage: Storage
  readonly secrets: Secrets
  readonly installations: Installations
  readonly failures: Failures
  /** Avoid disturbing this module's live writer; only record CAS and vault fencing establish authority. */
  readonly active: Set<string>
  readonly newRef: () => string
}

export interface Loaded {
  readonly revision: number | "absent"
  readonly record: SettingsRecord
}

const stored = <A>(sources: Sources, run: () => Promise<A>): Effect.Effect<A, StorageFailure> =>
  Effect.tryPromise({ try: run, catch: sources.failures.storage })

/** An error of the secret store may repeat what it was given, so it is never passed on. */
export const inSecrets = <A>(sources: Sources, step: "put" | "get" | "remove", run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => sources.failures.storage(new Error(`secret store ${step} failed`)) })

const lifetime = (key: PluginKey): string => {
  if (key.installationId === undefined) {throw new Error("settings require an installation identity")}
  return key.installationId
}
export const keyOf = (key: PluginKey, owner: string): string => recordKey(key.area, key.plugin, lifetime(key), owner)

const parsed = (sources: Sources, found: StoredRecord): Effect.Effect<SettingsRecord, StorageFailure> => {
  const record = parseRecord(found.value)
  return record === undefined
    ? Effect.fail(sources.failures.storage(new Error(`corrupt settings record ${found.key}`)))
    : Effect.succeed(record)
}

export const loadRecord = (sources: Sources, key: PluginKey, owner: string): Effect.Effect<Loaded, StorageFailure> =>
  Effect.flatMap(
    stored(sources, () => sources.storage.read("settings", keyOf(key, owner))),
    (found): Effect.Effect<Loaded, StorageFailure> =>
      found === undefined
        ? Effect.succeed({ revision: "absent", record: emptyRecord })
        : Effect.map(parsed(sources, found), (record) => ({ revision: found.revision, record })),
  )

export const listPlugin = (sources: Sources, key: PluginKey) =>
  Effect.flatMap(
    stored(sources, () => sources.storage.list("settings", prefixRange(recordKey(key.area, key.plugin, lifetime(key))))),
    Effect.forEach((found) => Effect.map(parsed(sources, found), (record) => ({ ...found, record }))),
  )

/** The exact acknowledged revision, or a conditional conflict. */
export const writeRecord = (sources: Sources, at: { readonly key: string } & Loaded) =>
  stored(sources, () =>
    sources.storage.save({ kind: "settings", key: at.key, value: at.record, expected: at.revision }))

/** False if the record changed meanwhile. */
export const saveRecord = (sources: Sources, at: { readonly key: string } & Loaded) =>
  Effect.map(writeRecord(sources, at), ({ saved }) => saved)

export const removeRecord = (sources: Sources, found: { readonly key: string; readonly revision: number }) =>
  stored(sources, () => sources.storage.remove("settings", found.key, found.revision))

/** The settings the active manifest declares; `undefined` if the plugin is not installed. */
export const settingsSnapshot = (sources: Sources, key: PluginKey) =>
  Effect.gen(function* () {
    const found = yield* sources.installations.get(key)
    if (found === undefined) {
      return
    }
    const manifest = yield* sources.installations.manifest(key.area, found.digest).pipe(
      Effect.mapError(sources.failures.storage),
    )
    return { installation: found, declared: new Map(manifest.settings.map((setting) => [setting.name, setting])) }
  })

export const declaredSettings = (sources: Sources, key: PluginKey) =>
  Effect.map(settingsSnapshot(sources, key), (snapshot) => snapshot?.declared)

/** One snapshot per owner, including the revision used for conditional publication. */
export const loadSnapshots = (sources: Sources, key: PluginKey, subject: Subject, settings: Iterable<ManifestSetting>) =>
  Effect.gen(function* () {
    const owners = new Set([...settings].map((setting) => ownerOf(setting, subject)))
    const records = new Map<string, Loaded>()
    for (const owner of owners) {
      if (owner !== undefined) {records.set(owner, yield* loadRecord(sources, key, owner))}
    }
    return records
  })

/** The records the subject reads from. */
export const loadRecords = (sources: Sources, key: PluginKey, subject: Subject, settings: Iterable<ManifestSetting>) =>
  Effect.map(loadSnapshots(sources, key, subject, settings), (records) =>
    new Map([...records].map(([owner, loaded]) => [owner, loaded.record])))

/** The stored value if it still matches the schema, else the default; a secret has no value. */
export function valueOf(setting: ManifestSetting, record: SettingsRecord | undefined) {
  if (setting.kind !== "value") {
    return
  }
  return fitting(setting, record === undefined ? undefined : entryOf(record.values, setting.name)) ?? setting.default
}
