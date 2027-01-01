import { Effect } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { InstallationSlot, PendingSwitch } from "../ports/installation.ts"
import { readParsed } from "./access.ts"
import type { Records } from "./access.ts"
import { cleanupTarget } from "./terminal-selection.ts"

/** A stage claim proves fresh-target admission, never completed migration. Exclude shared source data again. */
export const rejectedCleanup = (records: Records, slot: InstallationSlot, pending: PendingSwitch) => Effect.gen(function* () {
  const target = pending.stageClaimed === true ? cleanupTarget(pending) : undefined
  if (target === undefined) {return slot.cleanup}
  const archive = yield* readParsed(records, { kind: "archive", key: recordKey(slot.key.area, slot.key.plugin) }, parseArchive)
  const original = [slot.installation, slot.installation?.previous, slot.installation?.later, pending.selection?.previous, pending.selection?.later, archive?.parsed]
  if (original.some(one => one?.data === target.data) || slot.cleanup?.some(one => one.data === target.data) === true) {return slot.cleanup}
  return [...(slot.cleanup ?? []), target]
})
