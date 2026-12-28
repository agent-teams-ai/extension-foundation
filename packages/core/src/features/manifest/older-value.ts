import { Value } from "typebox/value"
import { canonicalJson } from "./canonical-json.ts"
import type { Json, JsonSchema } from "./types.ts"

// Available on every supported runtime, without requiring page or Node ambient types.
declare const TextEncoder: new () => { encode(text: string): Uint8Array }

export type OlderValue = { readonly ok: true; readonly value: Json }
  | { readonly ok: false; readonly reason: "invalid" | "ambiguous" | "limit" }
interface Budget { left: number; depth: number }
const object = (v: Json | undefined): v is JsonSchema => typeof v === "object" && v !== null && !Array.isArray(v)
const list = (v: Json | undefined): v is readonly Json[] => Array.isArray(v)
class Refused extends Error {
  readonly reason: "invalid" | "ambiguous" | "limit"
  constructor(reason: "invalid" | "ambiguous" | "limit") { super(reason); this.reason = reason }
}
const spend = (budget: Budget, count = 1): void => {
  budget.left -= count
  if (budget.left < 0 || budget.depth > 64) { throw new Refused("limit") }
}
function measure(value: Json, budget: Budget): void {
  spend(budget)
  budget.depth++
  if (list(value)) { value.forEach((entry) => { measure(entry, budget) }) }
  else if (object(value)) { Object.values(value).forEach((entry) => { measure(entry, budget) }) }
  budget.depth--
}
const checked = (schema: JsonSchema, value: Json, budget: Budget): boolean => {
  measure(value, budget)
  return Value.Check(schema, value)
}
function alternatives(schemas: readonly Json[], value: Json, budget: Budget): Json {
  const answers = new Map<string, Json>()
  for (const schema of schemas) {
    if (!object(schema)) { throw new Refused("invalid") }
    try {
      const answer = project(schema, value, budget)
      if (checked(schema, answer, budget)) { answers.set(canonicalJson(answer), answer) }
    } catch (error) {
      if (!(error instanceof Refused) || error.reason !== "invalid") { throw error }
    }
  }
  if (answers.size !== 1) { throw new Refused(answers.size === 0 ? "invalid" : "ambiguous") }
  const answer = answers.values().next().value
  if (answer === undefined) { throw new Refused("invalid") }
  return answer
}
function children(schema: JsonSchema, value: Json, budget: Budget): Json {
  const items = schema.items
  if (list(value) && object(items)) { return value.map((v) => project(items, v, budget)) }
  if (!object(value)) { return value }
  const properties = object(schema.properties) ? schema.properties : {}
  return Object.fromEntries(Object.entries(value).flatMap(([name, entry]): [string, Json][] => {
    const own = Object.entries(properties).find(([key]) => key === name)?.at(1)
    if (object(own)) { return [[name, project(own, entry, budget)]] }
    if (schema.additionalProperties === false) { return [] }
    return [[name, object(schema.additionalProperties) ? project(schema.additionalProperties, entry, budget) : entry]]
  }))
}
function project(schema: JsonSchema, value: Json, budget: Budget): Json {
  spend(budget)
  budget.depth++
  if (budget.depth > 64) { throw new Refused("limit") }
  try {
    let next = value
    if (list(schema.anyOf)) { next = alternatives(schema.anyOf, next, budget) }
    next = children(schema, next, budget)
    if (list(schema.allOf)) {
      for (const part of schema.allOf) {
        if (!object(part)) { throw new Refused("invalid") }
        next = project(part, next, budget)
      }
    }
    if (!checked(schema, next, budget)) { throw new Refused("invalid") }
    return next
  } finally {
    budget.depth--
  }
}

/** Remove only fields excluded by closed old objects. Never repair, coerce or fill stored values. */
export function olderValue(schema: JsonSchema, value: Json): OlderValue {
  const budget: Budget = { left: 100_000, depth: 0 }
  try {
    measure(schema, budget)
    measure(value, budget)
    const original = canonicalJson(value)
    if (new TextEncoder().encode(original).byteLength > 1_048_576) { return { ok: false, reason: "limit" } }
    const result = Value.Check(schema, value) ? value : project(schema, value, budget)
    const text = canonicalJson(result)
    if (new TextEncoder().encode(text).byteLength > 1_048_576) { return { ok: false, reason: "limit" } }
    const copy: unknown = JSON.parse(text)
    // The canonical text contains only JSON; TypeBox checks the resulting value with the target schema.
    if (!isJson(copy) || !Value.Check(schema, copy)) { return { ok: false, reason: "invalid" } }
    return { ok: true, value: copy }
  } catch (error) {
    return { ok: false, reason: error instanceof Refused ? error.reason : "invalid" }
  }
}
const isJsonObject = (value: unknown): boolean =>
  typeof value === "object" && value !== null && Object.values(value).every(isJson)
const isJson = (value: unknown): value is Json => value === null || typeof value === "string" || typeof value === "boolean"
  || (typeof value === "number" && Number.isFinite(value))
  || (Array.isArray(value) ? value.every(isJson) : isJsonObject(value))
