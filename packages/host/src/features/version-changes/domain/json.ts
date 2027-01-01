import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"

const isJsonObject = (value: unknown): boolean =>
  typeof value === "object" && value !== null && Object.values(value).every(isJson)
const isJson = (value: unknown): value is Json => value === null || typeof value === "string" || typeof value === "boolean"
  || (typeof value === "number" && Number.isFinite(value))
  || (Array.isArray(value) ? value.every(isJson) : isJsonObject(value))
// Top-level undefined, functions and symbols have no JSON text; the ambient overload overstates this result.
const stringifyJson = (value: unknown): string | undefined => JSON.stringify(value)
/** JSON is copied before each step and before storage. Class results may serialize to plain JSON. */
export const jsonCopy = (value: unknown): Json => {
  const text = stringifyJson(value)
  if (text === undefined) {throw new TypeError("not JSON")}
  const copy: unknown = JSON.parse(text, (_key, entry: unknown) => typeof entry === "object" && entry !== null ? Object.freeze(entry) : entry)
  if (!isJson(copy)) {throw new TypeError("not JSON")}
  canonicalJson(copy)
  return copy
}
export const withinLimit = (value: Json): boolean => new TextEncoder().encode(canonicalJson(value)).byteLength <= 1_048_576
