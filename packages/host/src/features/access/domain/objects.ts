import type { Json } from "@extension-foundation/core"

export interface ObjectId { readonly type: string; readonly id: readonly string[] }
/** The object a request needs a permission for. */
export type Needed = ObjectId | "every"
export interface ObjectSpec { readonly type: string; readonly id: readonly string[] }
export type Fields = { readonly [name: string]: Json }

export const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const ownField = (fields: unknown, name: string): Json | undefined =>
  isFields(fields) ? new Map(Object.entries(fields)).get(name) : undefined

/** Part by part: joined text would make `["a", "b/c"]` equal to `["a/b", "c"]`. */
export const sameObject = (left: ObjectId, right: ObjectId): boolean =>
  left.type === right.type
  && left.id.length === right.id.length
  && left.id.every((part, index) => part === right.id.at(index))

export const sameNeeded = (left: Needed, right: Needed): boolean =>
  left === "every" || right === "every" ? left === right : sameObject(left, right)

export const isObjectId = (value: unknown): value is ObjectId =>
  typeof value === "object" && value !== null
  && "type" in value && typeof value.type === "string"
  && "id" in value && Array.isArray(value.id) && Array.from(value.id).every((part) => typeof part === "string")

/** A list from a port: `every` alone would skip the holes of a sparse one. */
export const isObjectIds = (value: unknown): value is readonly ObjectId[] =>
  Array.isArray(value) && Array.from<unknown>(value).every(isObjectId)

const idPart = (value: Json | undefined): string | undefined => {
  if (typeof value === "string") {
    return value === "" ? undefined : value
  }
  return typeof value === "number" && Number.isSafeInteger(value) ? String(value) : undefined
}

/** A request that does not say which object it touches needs the permission for all of them. */
export function neededObject(spec: ObjectSpec | undefined, source: unknown): Needed {
  if (spec === undefined || spec.id.length === 0) {
    return "every"
  }
  const id: string[] = []
  for (const field of spec.id) {
    const part = idPart(ownField(source, field))
    if (part === undefined) {
      return "every"
    }
    id.push(part)
  }
  return { type: spec.type, id }
}

/** An event is emitted as `{ id, data }`; a state is asked with its item key as the input. */
export const objectSource = (kind: string, input: Json): unknown => (kind === "event" ? ownField(input, "data") : input)
