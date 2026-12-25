import type { Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"

const anyJson = Type.Unsafe<Json>({})

// `JSON.parse` answers only JSON data; the check gives that fact a type.
export const parseJson = (text: string): Json => {
  const value: unknown = JSON.parse(text)
  if (!Value.Check(anyJson, value)) {
    throw new TypeError("value is not JSON data")
  }
  return value
}

/** The value as storage keeps it: a detached copy without properties that JSON cannot carry. */
export const jsonCopy = (value: unknown): Json => parseJson(JSON.stringify(value))
