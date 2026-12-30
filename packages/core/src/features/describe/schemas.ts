import { isDescribed } from "../contract/index.ts"
import type { DefinedCallable, DefinedCollection } from "../contract/index.ts"
import { canonicalJson, collectionOutput, schemaWords } from "../manifest/index.ts"
import type { EffectKind, Json, JsonSchema } from "../manifest/index.ts"
import type { Needed } from "./definitions.ts"

type Change = (schema: JsonSchema) => JsonSchema

const isSchema = (value: Json): value is JsonSchema => typeof value === "object" && value !== null && !Array.isArray(value)

/** Applies `change` to every schema directly inside `schema`. Data such as `enum` and `default` is not a schema. */
const inner = (schema: JsonSchema, change: Change): JsonSchema => {
  const one = (value: Json): Json => (isSchema(value) ? change(value) : value)
  const many = (value: Json): Json => (Array.isArray(value) ? value.map(one) : one(value))
  const named = (value: Json): Json =>
    isSchema(value) ? Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, one(entry)])) : value
  return Object.fromEntries(Object.entries(schema).map(([word, value]): [string, Json] => {
    if (word === "properties" || word === "patternProperties") return [word, named(value)]
    if (word === "items" || word === "additionalProperties" || word === "anyOf" || word === "allOf") return [word, many(value)]
    return [word, value]
  }))
}

// TypeBox writes `Type.Record(Type.String(), X)` as one pattern for every key.
const anyKey = "^.*$"

const plain = (schema: JsonSchema): JsonSchema => {
  const { patternProperties, required, ...rest } = inner(schema, plain)
  const patterns = patternProperties !== undefined && isSchema(patternProperties) ? Object.entries(patternProperties) : []
  const [pattern, values] = patterns.at(0) ?? []
  const record = patterns.length === 1 && pattern === anyKey
  return {
    ...rest,
    // `required` is a set: the order of the properties in the source does not matter.
    ...(Array.isArray(required) ? { required: required.map(String).toSorted() } : {}),
    ...(record ? { additionalProperties: values ?? true } : {}),
    ...(record || patternProperties === undefined ? {} : { patternProperties }),
  }
}

/** A JSON copy of a TypeBox schema, as the manifest stores it. */
export const jsonSchemaOf = (schema: unknown): JsonSchema => {
  const copy: Json = JSON.parse(JSON.stringify(schema))
  return isSchema(copy) ? plain(copy) : {}
}

/** The keywords of `schema` that a manifest may not use. */
export const forbiddenWords = (schema: JsonSchema): readonly string[] => {
  const found = Object.keys(schema).filter((word) => !schemaWords.includes(word))
  inner(schema, (child) => {
    found.push(...forbiddenWords(child))
    return child
  })
  return found
}

/** The schema without `title`, `description` and `examples` at any depth: what a contract means. */
export const withoutTexts = (schema: JsonSchema): JsonSchema => {
  const { title: _title, description: _description, examples: _examples, ...rest } = inner(schema, withoutTexts)
  return rest
}

export interface Shape { readonly input: unknown; readonly output: unknown; readonly effect?: EffectKind }

/** Equal for two contracts that take and give the same data, whatever their texts say. */
export const fingerprint = (sha256: (text: string) => string, { input, output, effect }: Shape): string => {
  const shape = {
    input: withoutTexts(jsonSchemaOf(input)),
    output: withoutTexts(jsonSchemaOf(output)),
    ...(effect === undefined ? {} : { effect }),
  }
  return `sha256:${sha256(canonicalJson(shape))}`
}

/** The fingerprint of what a need points to: equal in the manifest of a plugin and in a described capability. */
export const contractOf = (sha256: (text: string) => string, { kind, input, output, effect, key, value }: Needed): string => {
  // A readable state is read like a capability that takes the key and gives the value.
  const shape = kind === "state" ? { input: key ?? {}, output: value, effect: "read" as const } : { input, output }
  return fingerprint(sha256, effect === undefined ? shape : { ...shape, effect })
}

/** Canonical input/output data shape of a described operation, independent of schema texts. */
export function operationShape(value: DefinedCallable): { readonly id: string; readonly input: JsonSchema; readonly output: JsonSchema } {
  if (!isDescribed(value) || value.kind !== "operation" ||
    !("op" in value) || typeof value.op !== "string" || !("input" in value) || !("output" in value)) {
    throw new TypeError("expected a described operation")
  }
  const finding = jsonSchemaOf(value.output)
  const collect = "allow" in value && Array.isArray(value.allow) && value.allow.length === 1 && value.allow.at(0) === "collect"
  return { id: value.op, input: withoutTexts(jsonSchemaOf(value.input)), output: withoutTexts(collect ? collectionOutput(finding) : finding) }
}

/** A collection's own input and one finding; the aggregate is derived separately. */
export function collectionShape(value: DefinedCollection): { readonly id: string; readonly input: JsonSchema; readonly finding: JsonSchema } {
  if (!isDescribed(value) || value.kind !== "operation" || !("op" in value) || typeof value.op !== "string" ||
      !("input" in value) || !("output" in value) || !("allow" in value) || !Array.isArray(value.allow) ||
      value.allow.length !== 1 || value.allow.at(0) !== "collect") throw new TypeError("expected a described collection")
  const input = jsonSchemaOf(value.input), finding = jsonSchemaOf(value.output)
  if (forbiddenWords(input).length > 0 || forbiddenWords(finding).length > 0) throw new TypeError("unsupported collection schema")
  return { id: value.op, input, finding }
}

/** The same shape fingerprint used when a plugin refers to this collection. */
export function collectionContract(value: DefinedCollection, sha256: (text: string) => string): string {
  const { input, finding } = collectionShape(value)
  return fingerprint(sha256, { input, output: finding })
}
