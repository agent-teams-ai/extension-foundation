import type { Json, JsonSchema } from "@extension-foundation/core"

const isSchema = (value: Json | undefined): value is JsonSchema =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const unsupported = (schema: Json | undefined): never => {
  throw new Error(`cannot derive a type from the schema ${JSON.stringify(schema)}`)
}

/** The type of exactly this value. Keys are sorted, so that their order does not reach the bytes. */
const literal = (value: Json): string => {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map(literal).join(", ")}]`
  }
  const fields = Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1))
    .map(([name, one]) => `${JSON.stringify(name)}: ${literal(one)}`)
  return fields.length === 0 ? "{ [key: string]: never }" : `{ ${fields.join("; ")} }`
}

const union = (types: readonly string[]): string => (types.length === 0 ? "never" : types.map((type) => `(${type})`).join(" | "))

const objectType = (schema: JsonSchema): string => {
  const { properties, additionalProperties, required } = schema
  const needed = new Set(Array.isArray(required) ? required : [])
  const fields = isSchema(properties)
    // Sorted, so that the order of the keys in the manifest does not reach the bytes.
    ? Object.entries(properties).toSorted(([left], [right]) => (left < right ? -1 : 1)).map(([name, value]) =>
        `${JSON.stringify(name)}${needed.has(name) ? "" : "?"}: ${isSchema(value) ? typeOf(value) : unsupported(value)}`)
    : []
  const shape = `{ ${fields.join("; ")} }`
  if (isSchema(additionalProperties)) {
    const record = `{ [key: string]: ${typeOf(additionalProperties)} }`
    return fields.length === 0 ? record : `${shape} & ${record}`
  }
  return properties === undefined && additionalProperties !== false ? "{ [key: string]: unknown }" : shape
}

const simple: ReadonlyMap<string, string> = new Map([
  ["string", "string"], ["number", "number"], ["integer", "number"], ["boolean", "boolean"], ["null", "null"],
])

const typed = (schema: JsonSchema, type: Json): string => {
  if (Array.isArray(type)) {
    return union(type.map((one) => typed(schema, one)))
  }
  if (type === "object") {
    return objectType(schema)
  }
  if (type === "array") {
    const { items } = schema
    if (items === undefined) {
      return "unknown[]"
    }
    return isSchema(items) ? `Array<${typeOf(items)}>` : unsupported(schema)
  }
  return (typeof type === "string" ? simple.get(type) : undefined) ?? unsupported(schema)
}

const listOf = (value: Json | undefined): readonly Json[] | undefined => (Array.isArray(value) ? value : undefined)

/** The TypeScript type of the data a JSON Schema of a manifest allows, as TypeBox `Static` gives it. */
export const typeOf = (schema: JsonSchema): string => {
  if (schema.const !== undefined) {
    return literal(schema.const)
  }
  const values = listOf(schema.enum)
  if (values !== undefined) {
    return union(values.map(literal))
  }
  const branch = (entry: Json): string => (isSchema(entry) ? typeOf(entry) : unsupported(entry))
  const parts = [
    ...(listOf(schema.anyOf) === undefined ? [] : [union(listOf(schema.anyOf)?.map(branch) ?? [])]),
    ...(listOf(schema.allOf)?.map(branch) ?? []),
    ...(schema.type === undefined
      ? schema.properties === undefined && schema.additionalProperties === undefined ? [] : [objectType(schema)]
      : [typed(schema, schema.type)]),
  ]
  if (parts.length === 0) {
    return "unknown"
  }
  return parts.length === 1 ? (parts.at(0) ?? "unknown") : parts.map((part) => `(${part})`).join(" & ")
}
