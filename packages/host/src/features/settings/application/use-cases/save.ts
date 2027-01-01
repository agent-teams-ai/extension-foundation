import type { Json, ManifestSetting } from "@extension-foundation/core"
import { Effect } from "effect"
import { originOf, originsOf } from "../../domain/addresses.ts"
import { fitting, ownerOf, secretLength } from "../../domain/values.ts"
import type { ReadBasis } from "../records/review-model.ts"
import type { PluginKey, Subject } from "../ports/neighbours.ts"
import { settingsSnapshot, loadRecord, loadSnapshots, valueOf } from "../records/records.ts"
import type { Loaded, Sources } from "../records/records.ts"

import { authorizeSave } from "../records/admission.ts"
import { commitOwner } from "../records/commit.ts"
import type { Change, NewSecret } from "../records/changes.ts"

type Declared = ReadonlyMap<string, ManifestSetting>
type Shown = ReadonlyMap<string, readonly string[]>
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
    const records = yield* loadSnapshots(sources, key, subject, declared.values())
    const address = (name: string): Json | undefined => {
      const setting = declared.get(name)
      // Only an ordinary value is an address: the text of a secret never reaches `sendTo`.
      if (setting?.kind !== "value") {
        return
      }
      const change = changes.find((entry) => entry.setting === setting)
      const owner = ownerOf(setting, subject)
      const current = valueOf(setting, owner === undefined ? undefined : records.get(owner)?.record)
      return change === undefined ? current : change.value ?? setting.default
    }
    const entered = new Map<string, NewSecret>()
    const refused: string[] = []
    for (const { setting, value } of changes) {
      if (setting.kind === "secret" && typeof value === "string") {
        const sendTo = originsOf(setting.sendTo, address)
        if (sendTo === undefined || !agreed(shown.get(setting.name), sendTo)) {
          refused.push(setting.name)
        } else {
          entered.set(setting.name, { ref: sources.newRef(), value, sendTo })
        }
      }
    }
    return { entered, refused, records }
  })

const reviewMatches = (expected: ReadBasis, actual: {
  readonly installation: { readonly installationId?: string; readonly revision?: number }
  readonly owner: string
  readonly current: Loaded
  readonly records: ReadonlyMap<string, Loaded>
}): boolean =>
  expected.installation.id === actual.installation.installationId &&
    expected.installation.revision === actual.installation.revision && expected.owner.revision === actual.current.revision &&
    expected.owner.key === actual.owner && [...expected.dependencies].every(([dependency, revision]) =>
      revision === (actual.records.get(dependency)?.revision ?? "absent"))

export const saveSettings = (
  sources: Sources,
  { key, subject, expected }: { readonly key: PluginKey; readonly subject: Subject; readonly expected?: ReadBasis },
  values: { readonly [name: string]: Json },
  shown: Shown,
) =>
  Effect.gen(function* () {
    const refuse = (problems: readonly string[]) => Effect.fail(sources.failures.value(key.plugin, problems))
    if (subject.kind !== "person") {
      return yield* refuse(["not a person"])
    }
    const snapshot = yield* settingsSnapshot(sources, key)
    if (snapshot === undefined) {
      return yield* refuse(["not installed"])
    }
    const { declared, installation } = snapshot
    const request = { key, subject, declared, shown }
    const { changes, refused } = changesOf(request, values)
    if (refused.length > 0) {
      return yield* refuse(refused)
    }
    if (new Set(changes.map(({ owner }) => owner)).size > 1) {
      return yield* refuse(["mixed owners"])
    }
    if (changes.length === 0 && expected === undefined) {return}
    const secrets = yield* secretsOf(sources, request, changes)
    const owner = changes.at(0)?.owner ?? (expected?.owner.key ?? `person:${subject.id}`)
    const current = secrets.records.get(owner) ?? (yield* loadRecord(sources, key, owner))
    if (current.record.closed === true) {return yield* refuse(["settings removed"])}
    if (expected !== undefined) {
      const matches = reviewMatches(expected, { installation, owner, current, records: secrets.records })
      if (!matches) {return yield* refuse(["settings review changed"])}
    }
    if (secrets.refused.length > 0) {return yield* refuse(secrets.refused)}
    if (changes.length === 0) {return}
    const admitted = yield* authorizeSave(sources, key.plugin)
    yield* commitOwner(admitted, { key, owner, current }, changes, secrets.entered)
  })
