import { Effect } from "effect"
import type { SettingsEdit, SettingsExpected, SettingsReview, SettingsWrite, ShownOrigins } from "../contracts/settings.ts"
import type { OwnerReview, ReadBasis } from "../application/records/review-model.ts"
import type { Sources } from "../application/records/records.ts"
import type { PluginKey, Subject } from "../application/ports/neighbours.ts"
import { saveSettings } from "../application/use-cases/save.ts"
import { frozen } from "../domain/values.ts"

const knownOwner = (owner: unknown): boolean => owner === "everyone" || owner === "person"
const missingReview = (expected: unknown): boolean => expected === undefined || expected === null

/** Validate the captured target after custody, independently of the public write union. */
export const installationChanged = (write: {
  readonly installationId?: string
  readonly installationRevision?: number
  readonly expected?: Pick<SettingsExpected, "installationId">
}, scoped: PluginKey): boolean =>
  (write.installationId ?? write.expected?.installationId) !== undefined &&
    (write.installationId ?? write.expected?.installationId) !== scoped.installationId ||
    (write.installationRevision !== undefined && write.installationRevision !== scoped.installationRevision)

const basisOf = (expected: SettingsExpected, subject: Subject): ReadBasis | undefined => {
  if (!knownOwner(expected.owner)) {return undefined}
  return {
    installation: { id: expected.installationId, revision: expected.installationRevision },
    owner: { key: expected.owner === "everyone" ? "everyone" : `person:${subject.id}`, revision: expected.revision },
    dependencies: new Map(expected.owner === "everyone" ? [] : [["everyone", expected.sharedRevision]]),
  }
}

export const publishReview = ({ basis, values, origins }: OwnerReview): SettingsReview => {
  const base = { installationId: basis.installation.id, installationRevision: basis.installation.revision, revision: basis.owner.revision }
  const expected: SettingsExpected = basis.owner.key === "everyone" ? { ...base, owner: "everyone" } :
    { ...base, owner: "person", sharedRevision: basis.dependencies.get("everyone") ?? "absent" }
  return frozen({ expected, values: Object.fromEntries(values), origins: Object.fromEntries(origins) })
}

export const shownOrigins = (shown: ShownOrigins = {}): ReadonlyMap<string, readonly string[]> => new Map(Object.entries(shown))

export const saveReviewedSettings = (sources: Sources, at: { readonly key: PluginKey; readonly subject: Subject }, edit: SettingsEdit) => {
  if (missingReview(edit.expected)) {
    return Effect.fail(sources.failures.value(at.key.plugin, ["settings review required"]))
  }
  const expected = basisOf(edit.expected, at.subject)
  return expected === undefined ? Effect.fail(sources.failures.value(at.key.plugin, ["settings review changed"])) :
    saveSettings(sources, { ...at, expected }, edit.values, shownOrigins(edit.shown))
}

export const saveAdmittedSettings = (sources: Sources, at: { readonly key: PluginKey; readonly subject: Subject },
  request: { readonly write: SettingsWrite; readonly authorize: () => Promise<boolean> }) => {
  const { write, authorize } = request
  const expected = write.expected === undefined ? undefined : basisOf(write.expected, at.subject)
  if (write.expected !== undefined && expected === undefined) {
    return Effect.fail(sources.failures.value(at.key.plugin, ["settings review changed"]))
  }
  return saveSettings({ ...sources, authorize }, { ...at, ...(expected === undefined ? {} : { expected }) }, write.values, shownOrigins(write.shown))
}
