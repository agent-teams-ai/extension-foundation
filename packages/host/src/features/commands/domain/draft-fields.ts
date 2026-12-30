import type { Json, JsonSchema } from "@extension-foundation/core"
interface Field { readonly plugin: string; readonly state: string; readonly field: string }
interface ObjectId { readonly type: string; readonly id: readonly string[] }
interface DraftInput {
  readonly policy: readonly Field[]
  readonly person: string
  readonly area: string
  readonly viewer: { readonly plugin: string; readonly installationId: string; readonly contribution: string; readonly digest: string }
  readonly target: { readonly plugin: string; readonly installationId: string; readonly data: string; readonly state: string; readonly object?: ObjectId }
  readonly schema: JsonSchema
}
const schemaObject = (value: Json | undefined): value is JsonSchema => typeof value === "object" && value !== null && !Array.isArray(value)
/** Exact JSON pointers into object properties only; arrays, unions and references are unsupported. */
const fieldSchema = (root: JsonSchema, field: string): JsonSchema | undefined => {
  if (!field.startsWith("/") || field.length > 2048) {return undefined}
  const parts = field.slice(1).split("/")
  if (parts.length > 16 || parts.some((part) => /~(?![01])/u.test(part))) {return undefined}
  let schema = root
  for (const encoded of parts) {
    if (schema.type !== "object" || ["$ref", "anyOf", "oneOf", "allOf", "if", "then", "else"].some((word) => Object.hasOwn(schema, word))) {return undefined}
    const name = encoded.replaceAll("~1", "/").replaceAll("~0", "~")
    if (name.replaceAll("~", "~0").replaceAll("/", "~1") !== encoded || !schemaObject(schema.properties)) {return undefined}
    const next = new Map(Object.entries(schema.properties)).get(name)
    if (!schemaObject(next)) {return undefined}
    schema = next
  }
  return schema.type === "string" && schema.writeOnly !== true && schema.format !== "password" ? schema : undefined
}
/** Called for an actually authorized OWN state observation. Matching never grants access. */
export const draftMatches = (digest: (value: Json) => string, input: DraftInput) => {
  if (input.viewer.plugin !== input.target.plugin || input.viewer.installationId !== input.target.installationId) {return []}
  return input.policy.flatMap((row) => {
    if (row.plugin !== input.target.plugin || row.state !== input.target.state) {return []}
    const schema = fieldSchema(input.schema, row.field)
    if (schema === undefined) {return []}
    const object = input.target.object === undefined ? null : { type: input.target.object.type, id: input.target.object.id }
    return [{ field: row.field, match: digest([
      "extension-foundation/ordinary-draft-match/1", input.person, input.area,
      [input.viewer.plugin, input.viewer.installationId, input.viewer.contribution, input.viewer.digest],
      [input.target.plugin, input.target.installationId, input.target.data, input.target.state, object], row.field, input.schema, schema,
    ]) }]
  })
}
