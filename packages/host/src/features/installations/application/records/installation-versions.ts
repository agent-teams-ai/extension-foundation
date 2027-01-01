import type { Json } from "@extension-foundation/core"
import { parseInstallation } from "../../domain/records.ts"
import { parseVacant } from "../../domain/selection-record.ts"

export const installationVersions = (value: Json, includeCleanup = true) => {
  const current = parseInstallation(value)
  const vacant = current === undefined ? parseVacant(value) : undefined
  const owner = current ?? vacant
  if (owner === undefined) { return void 0 }
  const pending = owner.pending
  return [current, current?.previous, current?.later, ...(includeCleanup ? owner.cleanup ?? [] : []),
    pending?.target, pending?.selection, pending?.selection?.previous, pending?.selection?.later,
  ].filter(one => one !== undefined)
}
