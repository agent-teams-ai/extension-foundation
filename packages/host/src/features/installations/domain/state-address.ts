import { canonicalJson } from "@extension-foundation/core"
import type { Json, ManifestState } from "@extension-foundation/core"
import { Value } from "typebox/value"
import { parseJson } from "./json.ts"

export interface StateSubject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export type StateAddress = { readonly owner: string; readonly item: string } | { readonly problems: readonly string[] }

const refused = (problem: string): { readonly problems: readonly string[] } => ({
  problems: [problem],
})

// `canonicalJson` throws `TypeError` for what JSON cannot say, a lone surrogate included.
const canonical = (value: Json): string | undefined => {
  try {
    return canonicalJson(value)
  } catch (error) {
    if (error instanceof TypeError) {
      return undefined
    }
    throw error
  }
}

const person = (subject: StateSubject): string => {
  if (subject.kind === "person") {
    return `person:${subject.id}`
  }
  if (subject.kind === "agent" && subject.for !== undefined) {
    return `person:${subject.for}`
  }
  return `${subject.kind}:${subject.id}`
}

const isObject = (value: Json | undefined): value is { readonly [key: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const objectOwner = (
  state: ManifestState,
  itemKey: Json | undefined,
): string | { readonly problems: readonly string[] } => {
  const type = state.object?.type
  if (state.object === undefined || type === undefined) {
    return refused("state names no object")
  }
  if (!isObject(itemKey)) {
    return refused("key is not an object")
  }
  const fields = new Map(Object.entries(itemKey))
  const values: Json[] = []
  for (const field of state.object.id) {
    const value = fields.get(field)
    if (value === undefined) {
      return refused(`key has no field ${field}`)
    }
    values.push(value)
  }
  const id = canonical(values)
  return id === undefined ? refused("key is not JSON data") : `${type}:${id}`
}

interface Item {
  readonly text: string
  /** The key as it was read, once; everything else is taken from this copy. */
  readonly key: Json | undefined
}

const itemOf = (state: ManifestState, itemKey: Json | undefined): Item | { readonly problems: readonly string[] } => {
  if (state.key === undefined) {
    return itemKey === undefined ? { text: "", key: undefined } : refused("state takes no key")
  }
  const text = itemKey === undefined ? undefined : canonical(itemKey)
  const key = text === undefined ? undefined : parseJson(text)
  if (text === undefined || !Value.Check(state.key, key)) {
    return refused("key does not match the schema")
  }
  return { text, key }
}

/** Whose record it is and which item, as the manifest describes the state. */
export function stateAddress(state: ManifestState, subject: StateSubject, itemKey: Json | undefined): StateAddress {
  const item = itemOf(state, itemKey)
  if ("problems" in item) {
    return item
  }
  if (state.for === "everyone") {
    return { owner: "", item: item.text }
  }
  if (state.for === "person") {
    return { owner: person(subject), item: item.text }
  }
  const owner = objectOwner(state, item.key)
  return typeof owner === "string" ? { owner, item: item.text } : owner
}

/** A part of an object ID as text: text stays, a safe integer is written in decimals. */
export const objectPart = (value: Json | undefined): string | undefined => {
  if (typeof value === "string") {
    return value
  }
  return typeof value === "number" && Number.isSafeInteger(value) ? String(value) : undefined
}

export interface NamedObject {
  readonly type: string
  readonly id: readonly string[]
}

/** The object that the key of a state `for: "object"` names. */
export function objectOfKey(
  state: ManifestState,
  itemKey: Json | undefined,
): NamedObject | { readonly problems: readonly string[] } {
  const type = state.object?.type
  if (state.object === undefined || type === undefined || !isObject(itemKey)) {
    return refused("key names no object")
  }
  const fields = new Map(Object.entries(itemKey))
  const id: string[] = []
  for (const field of state.object.id) {
    const part = objectPart(fields.get(field))
    if (part === undefined) {
      return refused(`key field ${field} is not text or a safe integer`)
    }
    id.push(part)
  }
  return { type, id }
}

const sameParts = (left: readonly (string | undefined)[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((part, index) => part === right.at(index))

/** Whether the owner part of a record key names this object. */
export function ownsObject(owner: string, object: NamedObject): boolean {
  if (!owner.startsWith(`${object.type}:[`)) {
    return false
  }
  const values = parseJson(owner.slice(object.type.length + 1))
  return Array.isArray(values) && sameParts(values.map(objectPart), object.id)
}

// An integer field stays an integer, else the key would no longer match its schema.
const renamedValue = (old: Json | undefined, part: string): Json =>
  typeof old === "number" && objectPart(Number(part)) === part ? Number(part) : part

/** The address of the same item after its object got another ID; `undefined` if the key cannot be rewritten. */
export function renamedAddress(
  object: { readonly type: string; readonly id: readonly string[] },
  item: string,
  to: NamedObject,
): { readonly owner: string; readonly item: string } | undefined {
  const key = parseJson(item)
  if (!isObject(key) || to.type !== object.type || to.id.length !== object.id.length) {
    return undefined
  }
  const next = new Map(Object.entries(key))
  const values = object.id.map((field, index) => renamedValue(next.get(field), to.id.at(index) ?? ""))
  object.id.forEach((field, index) => next.set(field, values.at(index) ?? ""))
  const owner = canonical(values)
  const text = canonical(Object.fromEntries(next))
  return owner === undefined || text === undefined ? undefined : { owner: `${object.type}:${owner}`, item: text }
}
