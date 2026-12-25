import type { Json, JsonSchema } from "@extension-foundation/core"
import { Value } from "typebox/value"
import { jsonCopy } from "./json.ts"

const MAXIMUM_BYTES = 1_048_576

export type CheckedValue = { readonly value: Json } | { readonly problems: readonly string[] }

export function checkStateValue(schema: JsonSchema, value: Json): CheckedValue {
  if (!Value.Check(schema, value)) {
    return {
      problems: Value.Errors(schema, value).map((error) => `${error.instancePath || "/"} ${error.message}`),
    }
  }
  const text = JSON.stringify(value)
  if (new TextEncoder().encode(text).byteLength > MAXIMUM_BYTES) {
    return { problems: ["too large"] }
  }
  return { value: jsonCopy(value) }
}
