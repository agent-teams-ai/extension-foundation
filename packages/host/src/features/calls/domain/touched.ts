import type { Json } from "@extension-foundation/core"

export interface ObjectSpec { readonly type: string; readonly id: readonly string[]; readonly revision?: string }
export interface ObjectRef { readonly type: string; readonly id: readonly string[]; readonly revision?: string }

const MAXIMUM_OBJECTS = 500

type Fields = { readonly [name: string]: Json }

export const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const fieldOf = (source: Json, name: string): unknown =>
  isFields(source) ? Object.getOwnPropertyDescriptor(source, name)?.value : undefined

const part = (source: Json, name: string): string | undefined => {
  const value = fieldOf(source, name)
  if (typeof value === "string") {
    return value === "" ? undefined : value
  }
  return typeof value === "number" && Number.isSafeInteger(value) ? String(value) : undefined
}

/** The object that `source` names, or nothing when a part of its ID is missing. */
export function objectOf(spec: ObjectSpec, source: Json): ObjectRef | undefined {
  const id = spec.id.flatMap((field) => part(source, field) ?? [])
  if (id.length === 0 || id.length !== spec.id.length) {
    return undefined
  }
  const revision = spec.revision === undefined ? undefined : part(source, spec.revision)
  return { type: spec.type, id, ...(revision === undefined ? {} : { revision }) }
}

/** The rows of the answer of a `listed` capability. */
export function rowsOf(output: Json): readonly Json[] | undefined {
  const rows = fieldOf(output, "items") ?? fieldOf(output, "visible")
  // The output was checked to be JSON of the declared type before it got here.
  return Array.isArray(rows) ? (rows as readonly Json[]) : undefined
}

export interface Declared {
  readonly object?: ObjectSpec
  readonly returns?: ObjectSpec
}

export const startedObjects = ({ object }: Declared, input: Json): readonly ObjectRef[] => {
  const found = object === undefined ? undefined : objectOf(object, input)
  return found === undefined ? [] : [found]
}

/** What a capability that changed something says it touched. */
export function changedObjects(
  target: Declared,
  input: Json,
  output: Json,
): { readonly objects: readonly ObjectRef[] } | { readonly unknownObjects: true } {
  const { object, returns } = target
  if (object === undefined && returns === undefined) {
    return { unknownObjects: true }
  }
  const rows = returns === undefined ? [] : rowsOf(output) ?? [output]
  const returned = returns === undefined ? [] : rows.flatMap((row) => objectOf(returns, row) ?? [])
  const all = [...startedObjects(target, input), ...returned]
  // One object is one entry; what the answer says about its revision is the newer one.
  const unique = new Map(all.map((found) => [JSON.stringify([found.type, found.id]), found]))
  return { objects: [...unique.values()].slice(0, MAXIMUM_OBJECTS) }
}
