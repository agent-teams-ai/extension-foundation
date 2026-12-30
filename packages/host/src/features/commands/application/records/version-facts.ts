import type { Json } from "@extension-foundation/core"
import { installFacts } from "./install-facts.ts"

/** One Host-owned review snapshot and the phase whose conditional checks apply. */
export interface VersionReview {
  readonly facts: NonNullable<ReturnType<typeof versionFacts>>
  readonly plugin: string
  readonly phase: "before-reserve" | "accepted"
}

export function versionFacts(value: Json) {
  const base = installFacts(value)
  if (base === undefined || typeof value !== "object" || value === null || !("current" in value) || typeof value.current !== "string") {return}
  return { ...base, current: value.current }
}
