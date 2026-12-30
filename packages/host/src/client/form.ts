import { CallError } from "@extension-foundation/core/run"
import type { Json, JsonSchema } from "@extension-foundation/core"
import type { Question, QuestionAnswer } from "../features/commands/contracts/host.ts"
import type { FormField, FormValue, ViewItem } from "./contracts.ts"

type JsonObject = { readonly [name: string]: Json }
const object = (value: Json | undefined): value is JsonObject => value !== null && typeof value === "object" && !Array.isArray(value)
const setOwn = <T>(record: { [name: string]: T }, name: string, value: T): void => {
  Object.defineProperty(record, name, { value, writable: true, enumerable: true, configurable: true })
}

export function answersOf(question: Question): readonly QuestionAnswer[] {
  const once = question.canAnswerOnce && question.for.startsWith("person:") && !question.more && question.items.length > 0
    && question.items.every(item => item.input !== undefined)
  return Object.freeze([...(once ? ["once" as const] : []), "session", "always", "no", "closed"] as const)
}

/** A missing mapping is not guessed: the caller must offer a form or an unsupported reason. */
export function inputOf(item: ViewItem, placeInput: Json): Json {
  if (item.input === undefined) { return placeInput }
  if (!object(placeInput)) { throw new CallError("unavailable", "never", { reason: "input" }) }
  const prototype: unknown = Object.getPrototypeOf(placeInput)
  if ((prototype !== null && prototype !== Object.getPrototypeOf({}))
    || Object.getOwnPropertySymbols(placeInput).length > 0
    || Object.values(Object.getOwnPropertyDescriptors(placeInput)).some(property => property.enumerable !== true || !("value" in property))) {
    throw new CallError("unavailable", "never", { reason: "input" })
  }
  const values = new Map(Object.entries(placeInput))
  const result: { [name: string]: Json } = {}
  for (const [field, source] of Object.entries(item.input)) {
    const value = values.get(source)
    if (value !== undefined) { setOwn(result, field, value) }
  }
  return Object.freeze(result)
}

function fieldOf(name: string, schema: Json, required: boolean): FormField | undefined {
  if (!object(schema)) { return undefined }
  if (["anyOf", "oneOf", "allOf", "not", "$ref"].some(key => Object.hasOwn(schema, key))) { return undefined }
  const title = typeof schema.title === "string" ? schema.title : name
  const base = { name, title, required }
  if (schema.type === "string") {
    if (schema.enum !== undefined) {
      if (!Array.isArray(schema.enum) || !schema.enum.every(value => typeof value === "string")) { return undefined }
      return Object.freeze({ ...base, kind: "choice", choices: Object.freeze([...schema.enum]) })
    }
    if (schema.format !== undefined && schema.format !== "date") { return undefined }
    return Object.freeze({ ...base, kind: schema.format === "date" ? "date" : typeof schema.maxLength === "number" && schema.maxLength > 200 ? "long-text" : "text" })
  }
  if (schema.type === "number" || schema.type === "integer" || schema.type === "boolean") { return Object.freeze({ ...base, kind: schema.type }) }
  return undefined
}

function requiredFields(value: Json | undefined): readonly string[] | undefined {
  if (value === undefined) { return [] }
  if (!Array.isArray(value) || !value.every((name: unknown): name is string => typeof name === "string")) { return undefined }
  return value
}

export function formOf(schema: JsonSchema, known?: Json): readonly FormField[] | undefined {
  if (!object(schema) || schema.type !== "object" || (schema.properties !== undefined && !object(schema.properties))) { return undefined }
  if (["anyOf", "oneOf", "allOf", "not", "$ref"].some(key => Object.hasOwn(schema, key))) { return undefined }
  const required = requiredFields(schema.required)
  if (required === undefined) { return undefined }
  const properties = object(schema.properties) ? schema.properties : {}
  const provided = object(known) ? known : {}
  if (required.every(name => Object.hasOwn(provided, name))) { return Object.freeze([]) }
  const fields: FormField[] = []
  for (const name of required) { if (!Object.hasOwn(properties, name) && !Object.hasOwn(provided, name)) { return undefined } }
  for (const [name, property] of Object.entries(properties)) {
    if (Object.hasOwn(provided, name)) { continue }
    const isRequired = required.includes(name)
    const field = fieldOf(name, property, isRequired)
    if (field === undefined && isRequired) { return undefined }
    if (field !== undefined) { fields.push(field) }
  }
  return Object.freeze(fields)
}

function valueOf(field: FormField, value: unknown): Json | undefined {
  if (field.kind === "boolean") { return typeof value === "boolean" ? value : undefined }
  if (field.kind === "number" || field.kind === "integer") {
    if (typeof value !== "number" && typeof value !== "string") { return undefined }
    if (typeof value === "string" && !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) { return undefined }
    const number = typeof value === "number" ? value : Number(value)
    return Number.isFinite(number) && (field.kind !== "integer" || Number.isInteger(number)) ? number : undefined
  }
  if (typeof value !== "string") { return undefined }
  if (field.kind === "choice" && field.choices?.includes(value) !== true) { return undefined }
  if (field.kind === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) { return undefined }
  return value
}

export function formValue(fields: readonly FormField[], values: { readonly [name: string]: unknown }): FormValue {
  const result: { [name: string]: Json } = {}, errors: { [name: string]: "required" | "format" } = {}
  for (const field of fields) {
    const property = Object.getOwnPropertyDescriptor(values, field.name)
    const value: unknown = property !== undefined && "value" in property ? property.value : undefined
    if (value === undefined || value === null || value === "") {
      if (field.required) { setOwn(errors, field.name, "required") }
      continue
    }
    const parsed = valueOf(field, value)
    if (parsed === undefined) { setOwn(errors, field.name, "format") }
    else { setOwn(result, field.name, parsed) }
  }
  return Object.keys(errors).length ? { ok: false, errors: Object.freeze(errors) } : { ok: true, value: Object.freeze(result) }
}
