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
