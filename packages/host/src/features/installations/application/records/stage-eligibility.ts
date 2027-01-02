import { canonicalJson } from "@extension-foundation/core"
import { Effect } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { jsonCopy } from "../../domain/json.ts"
import { recordKey } from "../../domain/record-key.ts"
import { parseInstallation, parseManifest } from "../../domain/records.ts"
import type { InstallationRecord } from "../../domain/records.ts"
import { parseVacant } from "../../domain/selection-record.ts"
import type { VacantRecord } from "../../domain/selection-record.ts"
import type { PendingSwitch } from "../ports/installation.ts"
import type { StageRequest } from "../ports/state-sets.ts"
import { readRecord } from "./access.ts"
import { borrowedSessionOwner } from "./storage-session.ts"
import type { States } from "./state-lookup.ts"

interface StageOwner { readonly slot: InstallationRecord | VacantRecord; readonly current: InstallationRecord | undefined; readonly pending: PendingSwitch }
const stageOwner = (states: States, request: StageRequest) => Effect.gen(function* () {
  const at = recordKey(request.key.area, request.key.plugin)
  const stored = yield* readRecord(states.records, "installation", at)
  const current = stored === undefined ? undefined : parseInstallation(stored.value)
  const vacant = stored === undefined || current !== undefined ? undefined : parseVacant(stored.value)
  const slot = current ?? vacant
  const session = yield* Effect.tryPromise({ try: () => states.records.storage.installationSlots.session(), catch: states.records.failures.storage })
  if (slot === undefined || slot.pending === undefined || slot.basis !== slot.pending.basis || borrowedSessionOwner(session) !== slot.pending.owner) {
    return yield* states.records.failures.storage({ code: "stage-owner" })
  }
  return { slot, current, pending: slot.pending }
})
const targetHeld = (states: States, request: StageRequest, source: StageOwner, archived: ReturnType<typeof parseArchive>): boolean =>
  source.slot.cleanup?.some(one => one.data === request.set) === true ||
  [source.current?.data, source.current?.previous?.data, source.current?.later?.data, archived?.data].includes(request.set) ||
  states.custody.holds(request.key.area).some(hold => hold.key.plugin === request.key.plugin && hold.set === request.set)
const stageTarget = (states: States, request: StageRequest, source: StageOwner) => Effect.gen(function* () {
  const target = source.pending.target
  const archive = yield* readRecord(states.records, "archive", recordKey(request.key.area, request.key.plugin))
  const archived = archive === undefined ? undefined : parseArchive(archive.value)
  if ((archive !== undefined && archived === undefined) || target === undefined || target.data !== request.set || target.digest !== request.digest || targetHeld(states, request, source, archived)) {
    return yield* states.records.failures.storage({ code: "stage-not-owned", target: request.set })
  }
  return target
})
const stageManifest = (states: States, request: StageRequest, version: string) => Effect.gen(function* () {
  const manifest = parseManifest(jsonCopy(request.manifest))
  const kept = yield* readRecord(states.records, "manifest", recordKey(request.key.area, request.digest))
  if (manifest === undefined || manifest.id !== request.key.plugin || manifest.version !== version || kept === undefined || canonicalJson(kept.value) !== canonicalJson(jsonCopy(manifest))) {
    return yield* states.records.failures.storage({ code: "stage-manifest", target: request.set })
  }
})
export const eligibleStage = (states: States, request: StageRequest) => Effect.gen(function* () {
  const source = yield* stageOwner(states, request)
  const target = yield* stageTarget(states, request, source)
  yield* stageManifest(states, request, target.version)
  return source.pending.request.attemptId
})
