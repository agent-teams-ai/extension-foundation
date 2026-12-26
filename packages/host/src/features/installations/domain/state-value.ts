import { canonicalJson } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Value } from "typebox/value"
import { parseJson } from "./json.ts"

const MAXIMUM_BYTES = 1_048_576

export type CheckedValue = { readonly value: Json } | { readonly problems: readonly string[] }

// The value is read once, into one JSON text. What is checked is the copy made of that text, and the same copy is
// stored: a getter or `toJSON` cannot answer the check with one value and the storage with another.
const serialized = (value: Json): string | undefined => {
  try {
    return canonicalJson(value)
  } catch {
    return undefined
  }
}

export function checkStateValue(schema: JsonSchema, value: Json): CheckedValue {
  const text = serialized(value)
  if (text === undefined) {
    return { problems: ["not JSON data"] }
  }
  if (new TextEncoder().encode(text).byteLength > MAXIMUM_BYTES) {
    return { problems: ["too large"] }
  }
  const copy = parseJson(text)
  if (!Value.Check(schema, copy)) {
    return { problems: Value.Errors(schema, copy).map((error) => `${error.instancePath || "/"} ${error.message}`) }
  }
  return { value: copy }
}
