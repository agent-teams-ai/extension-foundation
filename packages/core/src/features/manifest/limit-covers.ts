import { canonicalJson } from "./canonical-json.ts"
import type { Json } from "./types.ts"

type Fields = { readonly [name: string]: Json }

const isList = (value: Json): value is readonly Json[] => Array.isArray(value)
const isFields = (value: Json): value is Fields => typeof value === "object" && value !== null && !isList(value)

function covers(granted: Json, wanted: Json): boolean {
  if (isFields(granted) && isFields(wanted)) {
    const have = new Map(Object.entries(granted))
    const need = Object.entries(wanted)
    return need.length === have.size && need.every(([name, value]) => {
      const limit = have.get(name)
      return limit !== undefined && covers(limit, value)
    })
  }
  if (isList(granted) && isList(wanted)) {
    const allowed = new Set(granted.map(canonicalJson))
    return wanted.every((value) => allowed.has(canonicalJson(value)))
  }
  return canonicalJson(granted) === canonicalJson(wanted)
}

/** True when every value allowed by `wanted` is allowed by `granted`. What cannot be compared is not covered. */
export function limitCovers(granted: Json | undefined, wanted: Json | undefined): boolean {
  if (granted === undefined) {
    return true
  }
  if (wanted === undefined) {
    return false
  }
  try {
    return covers(granted, wanted)
  } catch (error) {
    if (error instanceof TypeError) {
      return false
    }
    throw error
  }
}
