import type { JsonSchema } from "./types.ts"

/** Only exact structural types; literals, annotations and value-bearing constraints never enter a public contract. */
export function isPublicSettingSchema(value: unknown): value is JsonSchema {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {return false}
  const object = value as Record<string, unknown>
  const keys = Object.keys(object)
  if (["string", "number", "integer", "boolean", "null"].includes(String(object.type))) {return keys.length === 1 && keys.at(0) === "type"}
  if (object.type === "array") {return keys.every((key) => key === "type" || key === "items") && isPublicSettingSchema(object.items)}
  if (object.type !== "object" || keys.some((key) => !["type", "properties", "required", "additionalProperties"].includes(key))) {return false}
  if (object.additionalProperties !== undefined && object.additionalProperties !== false) {return false}
  if (typeof object.properties !== "object" || object.properties === null || Array.isArray(object.properties)) {return false}
  const properties = object.properties as Record<string, unknown>
  if (!Object.values(properties).every(isPublicSettingSchema)) {return false}
  if (object.required === undefined) {return true}
  return Array.isArray(object.required) && object.required.every((key: unknown) => typeof key === "string" && Object.hasOwn(properties, key)) &&
    new Set(object.required).size === object.required.length
}

/** The source schema must not carry TypeBox-only modifiers or a custom static type lost in JSON. */
export function isPublicSettingSource(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {return false}
  const source = value as Record<string, unknown>
  const kind: unknown = Object.getOwnPropertyDescriptor(source, "~kind")?.value
  if (Reflect.ownKeys(source).some((key) => typeof key === "symbol" || (typeof key === "string" && key.startsWith("~") && key !== "~kind"))) {return false}
  const expected = new Map<string, string>([["String", "string"], ["Number", "number"], ["Integer", "integer"],
    ["Boolean", "boolean"], ["Null", "null"], ["Array", "array"], ["Object", "object"]])
  if (typeof kind !== "string" || expected.get(kind) === undefined || source.type !== expected.get(kind)) {return false}
  if (kind === "Array") {return isPublicSettingSource(source.items)}
  if (kind !== "Object") {return true}
  const properties = source.properties
  return typeof properties === "object" && properties !== null && !Array.isArray(properties) && Object.values(properties).every(isPublicSettingSource)
}
