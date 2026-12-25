import type { Json } from "./types.ts"

const isArray = (value: Json): value is readonly Json[] => Array.isArray(value)

const isPlain = (value: object): boolean => {
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// RFC 8785 refuses a lone surrogate: other implementations of the format cannot read such text.
const quoted = (text: string): string => {
  if (!text.isWellFormed()) {
    throw new TypeError("value is not JSON data: lone surrogate")
  }
  return JSON.stringify(text)
}

/** RFC 8785: keys by UTF-16 code units, no whitespace, numbers and strings as `JSON.stringify`. */
export function canonicalJson(value: Json): string {
  if (typeof value === "string") {
    return quoted(value)
  }
  if (value === null || typeof value === "boolean") {
    return JSON.stringify(value)
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return JSON.stringify(value)
  }
  // `Array.from` turns a hole into `undefined`, which is refused below.
  if (isArray(value)) {
    return `[${Array.from(value, canonicalJson).join(",")}]`
  }
  if (typeof value !== "object" || !isPlain(value)) {
    throw new TypeError("value is not JSON data")
  }
  const entries = Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1))
  return `{${entries.map(([key, entry]) => `${quoted(key)}:${canonicalJson(entry)}`).join(",")}}`
}
