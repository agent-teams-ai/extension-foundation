import { borrowedSessionOwner } from "./storage-session.ts"
import { Effect } from "effect"
import type { Storage } from "../ports/storage.ts"
import type { Failures } from "../ports/failures.ts"

/** Observe the already claimed owner; this never acquires or replaces the storage lifetime. */
export const borrowedInstallationOwner = (storage: Pick<Storage, "installationSlots">, owner: string, failures: Failures) => Effect.tryPromise({
  try: async () => {
    const session = await storage.installationSlots.session()
    if (borrowedSessionOwner(session) !== owner || owner.length === 0) {throw new Error("storage session changed")}
    return owner
  }, catch: failures.storage,
})
