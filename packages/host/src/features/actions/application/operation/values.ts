import { canonicalJson } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Compile } from "typebox/compile"

export const isJson = (value: unknown): value is Json => {
  try {
    canonicalJson(value as Json)
    return true
  } catch {
    return false
  }
}

export type Matches = (value: unknown) => value is Json

export const matcher = (schema: JsonSchema): Matches => {
  const compiled = Compile(schema)
  return (value): value is Json => isJson(value) && compiled.Check(value)
}

export const sameJson = (left: Json, right: Json): boolean => canonicalJson(left) === canonicalJson(right)
