import { canonicalJson } from "./canonical-json.ts"
import type { Json, JsonSchema } from "./types.ts"

export type Change = "same" | "compatible" | "breaking"
type Sides = { readonly input: Change; readonly output: Change }

const sides = (input: Change, output: Change): Sides => ({ input, output })
const same = sides("same", "same")
const breaking = sides("breaking", "breaking")
/** The new schema accepts more values: callers are unaffected, readers of results are not. */
const wider = sides("compatible", "breaking")
const narrower = sides("breaking", "compatible")

const rank: Readonly<Record<Change, number>> = { same: 0, compatible: 1, breaking: 2 }
const worse = (left: Change, right: Change): Change => (rank[left] >= rank[right] ? left : right)
const worst = (all: readonly Sides[]): Sides =>
  all.reduce((left, right) => sides(worse(left.input, right.input), worse(left.output, right.output)), same)

const annotations = new Set(["title", "description", "default", "examples"])
const lowerBounds = new Set(["minimum", "exclusiveMinimum", "minLength", "minItems"])
const upperBounds = new Set(["maximum", "exclusiveMaximum", "maxLength", "maxItems"])

const isSchema = (value: Json | undefined): value is JsonSchema =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isList = (value: Json | undefined): value is readonly Json[] => Array.isArray(value)
const equal = (left: Json | undefined, right: Json | undefined): boolean =>
  left === undefined || right === undefined ? left === right : canonicalJson(left) === canonicalJson(right)

const sorted = (list: readonly Json[]): Json[] =>
  list.toSorted((left, right) => (canonicalJson(left) < canonicalJson(right) ? -1 : 1))

/** Without annotations and with the unordered lists sorted; property names and data values are kept. */
function normalize(schema: Json): Json {
  if (!isSchema(schema)) {
    return schema
  }
  return Object.fromEntries(Object.entries(schema).flatMap(([key, value]): [string, Json][] => {
    if (annotations.has(key)) {
      return []
    }
    if (key === "properties" && isSchema(value)) {
      return [[key, Object.fromEntries(Object.entries(value).map(([name, child]) => [name, normalize(child)]))]]
    }
    if (key === "items" || key === "additionalProperties") {
      return [[key, normalize(value)]]
    }
    if ((key === "anyOf" || key === "allOf") && isList(value)) {
      return [[key, sorted(value.map(normalize))]]
    }
    if ((key === "required" || key === "enum") && isList(value)) {
      return [[key, sorted(value)]]
    }
    return [[key, value]]
  }))
}

const mapOf = (value: Json | undefined): Map<string, Json> => new Map(isSchema(value) ? Object.entries(value) : [])
const namesOf = (value: Json | undefined): Set<Json> => new Set(isList(value) ? value : [])

function properties(before: JsonSchema, after: JsonSchema): Sides {
  const [old, next] = [mapOf(before.properties), mapOf(after.properties)]
  const [wasRequired, isRequired] = [namesOf(before.required), namesOf(after.required)]
  const names = new Set([...old.keys(), ...next.keys(), ...wasRequired, ...isRequired].map(String))
  return worst([...names].map((name) => {
    if (!old.has(name) && !wasRequired.has(name)) {
      return isRequired.has(name) ? narrower : sides("compatible", "compatible")
    }
    if (!next.has(name) && !isRequired.has(name)) {
      return breaking
    }
    const requiredness = wasRequired.has(name) === isRequired.has(name) ? same : isRequired.has(name) ? narrower : wider
    return worst([requiredness, compare(old.get(name) ?? {}, next.get(name) ?? {})])
  }))
}

function variants(before: Json | undefined, after: Json | undefined): Sides {
  if (!isList(before) || !isList(after)) {
    return breaking
  }
  const [old, next] = [new Set(before.map((value) => canonicalJson(value))), new Set(after.map((value) => canonicalJson(value)))]
  const removed = [...old].some((value) => !next.has(value))
  const added = [...next].some((value) => !old.has(value))
  return removed ? (added ? breaking : narrower) : added ? wider : same
}

function bound(before: Json | undefined, after: Json | undefined, isLower: boolean): Sides {
  if (before === undefined) {
    return narrower
  }
  if (after === undefined) {
    return wider
  }
  if (typeof before !== "number" || typeof after !== "number") {
    return breaking
  }
  return (isLower ? after < before : after > before) ? wider : narrower
}

function openness(before: Json | undefined, after: Json | undefined): Sides {
  const [wasOpen, isOpen] = [before === undefined || before === true, after === undefined || after === true]
  if (wasOpen && isOpen) {
    return same
  }
  if (wasOpen && after === false) {
    return narrower
  }
  if (before === false && isOpen) {
    return wider
  }
  return breaking
}

function keyword(key: string, before: Json | undefined, after: Json | undefined): Sides {
  if (equal(before, after)) {
    return same
  }
  if (lowerBounds.has(key) || upperBounds.has(key)) {
    return bound(before, after, lowerBounds.has(key))
  }
  if (key === "enum" || key === "anyOf") {
    return variants(before, after)
  }
  if (key === "additionalProperties") {
    return openness(before, after)
  }
  if (key === "items" && isSchema(before) && isSchema(after)) {
    return compare(before, after)
  }
  if (key === "type" && before === "integer" && after === "number") {
    return wider
  }
  if (key === "type" && before === "number" && after === "integer") {
    return narrower
  }
  return breaking
}

function compare(before: Json, after: Json): Sides {
  if (equal(before, after)) {
    return same
  }
  if (!isSchema(before) || !isSchema(after)) {
    return breaking
  }
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  keys.delete("properties")
  keys.delete("required")
  const [old, next] = [mapOf(before), mapOf(after)]
  return worst([properties(before, after), ...[...keys].map((key) => keyword(key, old.get(key), next.get(key)))])
}

/** What a change of a schema means for those who send (`input`) and those who receive (`output`) its values. */
export function compareSchemas(before: JsonSchema, after: JsonSchema): { readonly input: Change; readonly output: Change } {
  return compare(normalize(before), normalize(after))
}
