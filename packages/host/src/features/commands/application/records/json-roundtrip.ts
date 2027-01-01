import type { Json } from "@extension-foundation/core"

const isJson = (value: unknown): value is Json => {
  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") {return true}
  if (typeof value !== "object") {return false}
  const values: readonly unknown[] = Array.isArray(value) ? value : Object.values(value)
  return values.every(isJson)
}

/** Inspect only freshly decoded JSON, never enumerate the caller's object a second time. */
export function jsonRoundtrip(value: unknown): Json {
  const decoded: unknown = JSON.parse(JSON.stringify(value))
  if (!isJson(decoded)) {throw new TypeError("invalid decoded JSON")}
  return decoded
}
