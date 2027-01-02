import type { Json } from "@extension-foundation/core"

const isObject = (value: Json): value is { readonly [key: string]: Json } =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** Parses Host-owned review bytes defensively; this is not a page payload schema. */
export function installFacts(value: Json) {
  if (!isObject(value)) {return}
  const { source, digest, condition, basis, display, choices, installationId, data, headRevision, generationId } = value
  if (typeof source !== "string" || typeof digest !== "string" || typeof condition !== "string" ||
    typeof basis !== "string" || typeof display !== "string" || typeof choices !== "string" ||
    typeof installationId !== "string" || typeof data !== "string" || typeof headRevision !== "string" || typeof generationId !== "string") {return}
  return { source, digest, condition, basis, display, choices, installationId, data, headRevision, generationId }
}
