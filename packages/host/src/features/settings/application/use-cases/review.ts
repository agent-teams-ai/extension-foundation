import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { originsOf } from "../../domain/addresses.ts"
import type { OwnerScope, ReadBasis } from "../records/review-model.ts"
import { ownerOf } from "../../domain/values.ts"
import type { PluginKey, Subject } from "../ports/neighbours.ts"
import { loadRecord, loadSnapshots, settingsSnapshot, valueOf } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

/** The plugin read facet stays values-only; management explicitly selects one writer and one reviewed snapshot. */
export const reviewSettings = (sources: Sources, at: { readonly key: PluginKey; readonly subject: Subject }, owner: OwnerScope) =>
  Effect.gen(function* () {
    const { key, subject } = at
    const refuse = (problem: string) => Effect.fail(sources.failures.value(key.plugin, [problem]))
    if (subject.kind !== "person") {return yield* refuse("not a person")}
    const snapshot = yield* settingsSnapshot(sources, key)
    if (snapshot === undefined) {return yield* refuse("not installed")}
    const { installation, declared } = snapshot
    const { installationId, revision: installationRevision } = installation
    if (installationId === undefined || installationRevision === undefined) {return yield* refuse("settings review unavailable")}
    const records = yield* loadSnapshots(sources, key, subject, declared.values())
    const name = owner === "everyone" ? "everyone" : `person:${subject.id}`
    const current = records.get(name) ?? (yield* loadRecord(sources, key, name))
    if (current.record.closed === true) {return yield* refuse("settings removed")}
    const basis: ReadBasis = {
      installation: { id: installationId, revision: installationRevision },
      owner: { key: name, revision: current.revision },
      dependencies: new Map(owner === "everyone" ? [] : [["everyone", records.get("everyone")?.revision ?? "absent"]]),
    }
    const values = new Map<string, Json>()
    const mutableOrigins = new Map<string, readonly string[]>()
    for (const [settingName, setting] of declared) {
      if (setting.for !== owner) {continue}
      values.set(settingName, setting.kind === "secret" ? { secret: true, name: settingName } : valueOf(setting, current.record) ?? null)
      if (setting.kind !== "secret") {continue}
      const sendTo = originsOf(setting.sendTo, (other) => {
        const found = declared.get(other)
        const from = found === undefined ? undefined : ownerOf(found, subject)
        return found === undefined ? undefined : valueOf(found, from === undefined ? undefined : records.get(from)?.record)
      })
      if (sendTo !== undefined) {mutableOrigins.set(settingName, sendTo)}
    }
    return { basis, values, origins: mutableOrigins }
  })
