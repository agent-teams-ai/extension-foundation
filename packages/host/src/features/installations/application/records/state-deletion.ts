import { Effect } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseArchive } from "../../domain/archive-record.ts"
import { parseVacant, sameSelectionFact } from "../../domain/selection-record.ts"
import { parseInstallation } from "../../domain/records.ts"
import type { PluginKey } from "../ports/installation.ts"
import { readRecord } from "./access.ts"
import type { States } from "./state-lookup.ts"

export interface DeleteApproval { readonly installationId: string; readonly archiveRevision?: number }

const ownerOf = (states: States, plugin: PluginKey) => Effect.gen(function* () {
  const key = recordKey(plugin.area, plugin.plugin)
  const installed = yield* readRecord(states.records, "installation", key)
  const archived = yield* readRecord(states.records, "archive", key)
  const installation = installed === undefined ? undefined : parseInstallation(installed.value)
  const vacant = installed === undefined || installation !== undefined ? undefined : parseVacant(installed.value)
  if (installed !== undefined && installation === undefined && vacant === undefined) {return yield* states.records.failures.storage({ code: "installation-corrupt", key })}
  const archive = archived === undefined ? undefined : parseArchive(archived.value)
  if (archived !== undefined && archive === undefined) {return yield* states.records.failures.storage({ code: "archive-corrupt", key })}
  if ((installation !== undefined && !sameSelectionFact(installation.key, plugin)) || (archive !== undefined && !sameSelectionFact(archive.key, plugin))) {return yield* states.records.failures.storage({ code: "cleanup-owner-changed", target: plugin.plugin })}
  return { installation, installationRevision: installed?.revision, pending: (installation ?? vacant)?.pending, archive, archiveRevision: archived?.revision }
})

/** Derive only positively owned sets. Unknown legacy namespaces never become deletion scope. */
export const stateDeletion = (states: States, key: PluginKey, approval?: DeleteApproval) => Effect.gen(function* () {
  const seen = yield* ownerOf(states, key)
  const archived = approval?.archiveRevision !== undefined || seen.archive !== undefined
  const owner = archived ? seen.archive : seen.installation
  const lifetime = approval?.installationId ?? owner?.installationId
  if (owner === undefined || lifetime === undefined || owner.installationId !== lifetime) {return yield* states.records.failures.storage({ code: "cleanup-owner-required", target: key.plugin })}
  const data = Object.freeze(archived ? [owner.data] : [...new Set([seen.installation!.data, seen.installation!.previous?.data, seen.installation!.later?.data].filter(one => one !== undefined))])
  const identity = jsonCopy(owner)
  const revision = archived ? approval?.archiveRevision ?? seen.archiveRevision : seen.installationRevision
  const validate = Effect.gen(function* () {
    const current = yield* ownerOf(states, key)
    if (current.archive !== undefined && current.archive.deleting === undefined) {return yield* states.records.failures.storage({ code: "archive-delete-not-started", target: key.plugin })}
    const actual = archived ? current.archive : current.installation
    const actualRevision = archived ? current.archiveRevision : current.installationRevision
    if (actual === undefined || actual.installationId !== lifetime || actualRevision !== revision ||
      (archived ? current.installation !== undefined : current.archive !== undefined) || !sameSelectionFact(actual, identity) ||
      current.pending !== undefined || states.custody.holds(key.area).some(hold => hold.key.plugin === key.plugin && data.includes(hold.set))) {
      return yield* states.records.failures.storage({ code: "cleanup-owner-changed", target: key.plugin })
    }
  })
  return { data, validate }
})
