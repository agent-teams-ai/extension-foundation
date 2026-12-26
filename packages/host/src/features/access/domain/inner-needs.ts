import type { Json, JsonSchema, NeedUse } from "@extension-foundation/core"
import { isFields, neededObject, ownField } from "./objects.ts"
import type { Fields, Needed, ObjectSpec } from "./objects.ts"

export interface Inner {
  /** The fields of the inner input that are known before the operation runs. */
  readonly known: Fields
  readonly needed: Needed
}

/** A need that says which object it is about: `"every"`, or all fields of the object and no others. */
export function namesObject({ on }: NeedUse, spec: ObjectSpec): boolean {
  if (on === undefined || on === "every") {
    return on === "every"
  }
  const parts = Object.keys(on)
  return parts.length === spec.id.length && spec.id.every((field) => Object.hasOwn(on, field))
}

export const namesSettings = (use: NeedUse): boolean =>
  typeof use.on === "object" && Object.values(use.on).some((from) => typeof from !== "string")

/** What an inner call will be about. `"skip"`: not known yet, it is judged when it is called. */
export function innerNeed(
  use: NeedUse,
  from: { readonly outer: Fields; readonly settings: Fields },
  spec: ObjectSpec | undefined,
): Inner | "skip" {
  const { on } = use
  // Without `on` the object is not named: step 3a has refused that for a target that has one.
  if (on === undefined || on === "every") {
    return { known: {}, needed: "every" }
  }
  const entries: [string, Json][] = []
  let unknown = false
  for (const [part, source] of Object.entries(on)) {
    const value = typeof source === "string"
      ? ownField(from.outer, source)
      : ownField(from.settings, source.setting)
    if (value === undefined) {
      unknown = true
    } else {
      entries.push([part, value])
    }
  }
  if (unknown && spec !== undefined) {
    return "skip"
  }
  const known = Object.fromEntries(entries)
  return { known, needed: neededObject(spec, known) }
}

/**
 * Only a plain, explicitly closed object proves the whole input before execution. More complex schemas wait for
 * the actual call. Every named field, also an optional one, must be known; no extra field may be inferred away.
 */
export function knowsAll(schema: JsonSchema | undefined, known: Fields): boolean {
  if (schema === undefined || !isFields(schema)) {
    return false
  }
  const plain = ["type", "properties", "required", "additionalProperties", "minProperties", "maxProperties",
    "enum", "const", "title", "description", "default", "examples"]
  const { properties } = schema
  return schema.type === "object" && schema.additionalProperties === false
    && Object.keys(schema).every((word) => plain.includes(word))
    && properties !== undefined && isFields(properties)
    && Object.keys(properties).every((name) => Object.hasOwn(known, name))
    && Object.keys(known).every((name) => Object.hasOwn(properties, name))
}
