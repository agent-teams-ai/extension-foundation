import type { Json, ManifestSetting } from "@extension-foundation/core"
import { Effect } from "effect"
import { originOf, originsOf } from "../../domain/addresses.ts"
import { entryOf, fitting, ownerOf, secretLength } from "../../domain/values.ts"
import type { SettingsRecord } from "../../domain/values.ts"
import type { PluginKey, StorageFailure, Subject } from "../ports/neighbours.ts"
import { declaredSettings, inSecrets, keyOf, loadRecord, loadRecords, saveRecord, valueOf } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

const writeAttempts = 16

type Declared = ReadonlyMap<string, ManifestSetting>
type Shown = { readonly [secret: string]: readonly string[] }
/** One checked change of one setting. `value` is `null` to remove. */
interface Change {
  readonly setting: ManifestSetting
  readonly owner: string
  readonly value: Json
}
interface NewSecret {
  readonly ref: string
  readonly value: string
  readonly sendTo: readonly string[]
}
interface Request {
  readonly key: PluginKey
  readonly subject: Subject
  readonly declared: Declared
  /** The origins the person saw, by the name of the secret. */
  readonly shown: Shown
}

/** Names of the settings that are used as an address of a secret. */
const addresses = (declared: Declared): ReadonlySet<string> =>
  new Set([...declared.values()].flatMap((setting) =>
    setting.kind === "secret" ? setting.sendTo.flatMap((entry) => (typeof entry === "string" ? [] : [entry.setting])) : []))

function accepted(setting: ManifestSetting, value: Json, isAddress: boolean): boolean {
  if (value === null) {
    return true
  }
  if (setting.kind === "secret") {
    return typeof value === "string" && value.length > 0 && value.length <= secretLength
  }
  return fitting(setting, value) !== undefined && (!isAddress || originOf(value) !== undefined)
}

/** The changes, or the names that cannot be saved. Each value is read once. */
function changesOf({ declared, subject }: Request, values: { readonly [name: string]: Json }) {
  const used = addresses(declared)
  const changes: Change[] = []
  const refused: string[] = []
  for (const [name, value] of Object.entries(values)) {
    const setting = declared.get(name)
    const owner = setting === undefined ? undefined : ownerOf(setting, subject)
    if (setting === undefined || owner === undefined || !accepted(setting, value, used.has(name))) {
      refused.push(name)
    } else {
      changes.push({ setting, owner, value: value !== null && setting.kind === "value" ? fitting(setting, value) ?? null : value })
    }
  }
  return { changes, refused }
}

/** Whether the person saw exactly the addresses the secret would be bound to. */
const agreed = (shown: readonly string[] | undefined, sendTo: readonly string[]): boolean =>
  JSON.stringify(shown?.map(originOf)) === JSON.stringify(sendTo)

/** The new secrets, bound to the addresses as they are when the person enters them. */
const secretsOf = (sources: Sources, request: Request, changes: readonly Change[]) =>
  Effect.gen(function* () {
    const { key, subject, declared, shown } = request
    const records = yield* loadRecords(sources, key, subject, declared.values())
    const address = (name: string): Json | undefined => {
      const setting = declared.get(name)
      // Only an ordinary value is an address: the text of a secret never reaches `sendTo`.
      if (setting?.kind !== "value") {
        return
      }
      const change = changes.find((entry) => entry.setting === setting)
      const owner = ownerOf(setting, subject)
      const current = valueOf(setting, owner === undefined ? undefined : records.get(owner))
      return change === undefined ? current : change.value ?? setting.default
    }
    const entered = new Map<string, NewSecret>()
    const refused: string[] = []
    for (const { setting, value } of changes) {
      if (setting.kind === "secret" && typeof value === "string") {
        const sendTo = originsOf(setting.sendTo, address)
        if (sendTo === undefined || !agreed(entryOf(shown, setting.name), sendTo)) {
          refused.push(setting.name)
        } else {
          entered.set(setting.name, { ref: sources.newRef(), value, sendTo })
        }
      }
    }
    return { entered, refused }
  })

function applied(record: SettingsRecord, changes: readonly Change[], entered: ReadonlyMap<string, NewSecret>) {
  const values = new Map(Object.entries(record.values))
  const secrets = new Map(Object.entries(record.secrets))
  for (const { setting, value } of changes) {
    const { name, kind } = setting
    const secret = entered.get(name)
    if (kind === "value") {
      if (value === null) {
        values.delete(name)
      } else {
        values.set(name, value)
      }
    } else if (secret === undefined) {
      secrets.delete(name)
    } else {
      secrets.set(name, { ref: secret.ref, sendTo: [...secret.sendTo] })
    }
  }
  return { values: Object.fromEntries(values), secrets: Object.fromEntries(secrets) }
}

/** A secret that is already replaced stays replaced when its old value cannot be removed. */
const discard = (sources: Sources, ref: string): Effect.Effect<void> =>
  inSecrets(sources, "remove", () => sources.secrets.remove(ref)).pipe(
    Effect.catchCause(() => Effect.logWarning("a secret without use could not be removed")),
  )

/**
 * A failed save may have been stored all the same, so a new secret is removed only when the record, read again, does
 * not hold it. If it cannot be read, the secret stays.
 */
const discardUnheld = (
  sources: Sources,
  at: { readonly key: PluginKey; readonly owner: string },
  ref: string,
): Effect.Effect<void> =>
  loadRecord(sources, at.key, at.owner).pipe(
    Effect.flatMap(({ record }) =>
      Object.values(record.secrets).some((held) => held.ref === ref) ? Effect.void : discard(sources, ref)),
    Effect.catchCause(() => Effect.logWarning("a secret that may be without use was kept")),
  )

/** Writes one record; answers the references it no longer holds. */
const writeOwner = (
  sources: Sources,
  at: { readonly key: PluginKey; readonly owner: string },
  apply: (record: SettingsRecord) => SettingsRecord,
): Effect.Effect<readonly string[], StorageFailure> =>
  Effect.gen(function* () {
    for (let tried = 0; tried < writeAttempts; tried += 1) {
      const current = yield* loadRecord(sources, at.key, at.owner)
      const record = apply(current.record)
      if (yield* saveRecord(sources, { key: keyOf(at.key, at.owner), revision: current.revision, record })) {
        return Object.entries(current.record.secrets)
          .filter(([name, old]) => entryOf(record.secrets, name)?.ref !== old.ref)
          .map(([, old]) => old.ref)
      }
    }
    return yield* Effect.fail(sources.failures.storage(new Error("the settings keep changing")))
  })

/** Puts the secrets, then writes the records, then removes what was replaced. Unused new secrets never stay. */
const commit = (
  sources: Sources,
  key: PluginKey,
  changes: readonly Change[],
  entered: ReadonlyMap<string, NewSecret>,
): Effect.Effect<void, StorageFailure> =>
  Effect.suspend(() => {
    // The new references that no saved record holds yet, with the owner whose record would.
    const unused = new Map<string, string>()
    const work = Effect.gen(function* () {
      for (const { setting, owner } of changes) {
        const secret = entered.get(setting.name)
        if (secret !== undefined) {
          unused.set(secret.ref, owner)
          yield* inSecrets(sources, "put", () => sources.secrets.put(secret.ref, secret.value))
        }
      }
      for (const owner of new Set(changes.map((change) => change.owner))) {
        const own = changes.filter((change) => change.owner === owner)
        const replaced = yield* writeOwner(sources, { key, owner }, (record) => applied(record, own, entered))
        for (const { setting } of own) {
          const secret = entered.get(setting.name)
          if (secret !== undefined) {
            unused.delete(secret.ref)
          }
        }
        yield* Effect.forEach(replaced, (ref) => discard(sources, ref), { discard: true })
      }
    })
    const cleanup = Effect.suspend(() =>
      Effect.forEach([...unused], ([ref, owner]) => discardUnheld(sources, { key, owner }, ref), { discard: true }))
    return work.pipe(Effect.ensuring(cleanup), Effect.uninterruptible)
  })

export const saveSettings = (
  sources: Sources,
  { key, subject }: { readonly key: PluginKey; readonly subject: Subject },
  values: { readonly [name: string]: Json },
  shown: Shown,
) =>
  Effect.gen(function* () {
    const refuse = (problems: readonly string[]) => Effect.fail(sources.failures.value(key.plugin, problems))
    if (subject.kind !== "person") {
      return yield* refuse(["not a person"])
    }
    const declared = yield* declaredSettings(sources, key)
    if (declared === undefined) {
      return yield* refuse(["not installed"])
    }
    const request = { key, subject, declared, shown }
    const { changes, refused } = changesOf(request, values)
    if (refused.length > 0) {
      return yield* refuse(refused)
    }
    const secrets = yield* secretsOf(sources, request, changes)
    if (secrets.refused.length > 0) {
      return yield* refuse(secrets.refused)
    }
    yield* commit(sources, key, changes, secrets.entered)
  })
