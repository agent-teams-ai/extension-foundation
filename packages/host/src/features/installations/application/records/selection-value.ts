import type { Json } from "@extension-foundation/core"
import type { InstallationSlot } from "../ports/installation.ts"
import { jsonCopy } from "../../domain/json.ts"

export const slotValue = (slot: InstallationSlot): Json => {
  const { installation, key, basis, pending, receipts, cleanup, domainId, generationSequence } = slot
  const active = installation === undefined ? { key, vacant: true, basis } : { ...installation, revision: undefined, basis }
  return jsonCopy({ ...active, pending, receipts, cleanup, domainId, generationSequence })
}
