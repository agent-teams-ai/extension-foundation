import type { Json } from "@extension-foundation/core"
import type { Installation } from "../ports/records.ts"
import type { RetainedArchive } from "../ports/retention.ts"
import { removalChoice } from "./retention.ts"
const isObject = (value: Json): value is { readonly [key: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value)

export function removalFacts(value: Json) {
  if (!isObject(value)) {return}
  const { installationId, condition, basis, current, generationId, removedAt, display, archive } = value
  if (typeof removedAt !== "number" || !Number.isSafeInteger(removedAt) || removedAt < 0) {return}
  if (typeof installationId !== "string" || typeof condition !== "string" || typeof basis !== "string" || typeof current !== "string" ||
    typeof generationId !== "string" || typeof display !== "string" || typeof archive !== "string") {return}
  return { installationId, condition, basis, current, generationId, removedAt, display, archive }
}

export const removalArchive = (current: Installation, removedAt: number, mode: "keep" | "delete", existing?: RetainedArchive): RetainedArchive => existing ?? {
  key: current.key, installationId: current.installationId, revision: 0, version: current.version, digest: current.digest,
  source: current.source, data: current.data, generation: current.generation, removedAt, ...(mode === "delete" ? { expiresAt: removedAt } : {}),
}
export const removalBindingChoice = (value: Json, mode: "keep" | "delete"): string | undefined => {
  const facts = removalFacts(value)
  if (facts === undefined) {return}
  if (facts.archive !== "null") {
    // These bytes were created and detached by the Host review owner, never supplied by a page.
    try {
      const archived: unknown = JSON.parse(facts.archive)
      if (typeof archived !== "object" || archived === null || !("removedAt" in archived) || typeof archived.removedAt !== "number") {return}
      if ("expiresAt" in archived) {
        const { expiresAt } = archived
        if (typeof expiresAt !== "number") {return}
        return removalChoice({ removedAt: archived.removedAt, expiresAt }, mode)
      }
      return removalChoice({ removedAt: archived.removedAt }, mode)
    } catch { return }
  }
  return removalChoice({ removedAt: facts.removedAt, ...(mode === "delete" ? { expiresAt: facts.removedAt } : {}) }, mode)
}
