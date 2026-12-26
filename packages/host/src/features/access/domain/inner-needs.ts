import type { Json, NeedUse } from "@extension-foundation/core"
import { neededObject, ownField } from "./objects.ts"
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
  if (on === "every" || (on === undefined && spec === undefined)) {
    return { known: {}, needed: "every" }
  }
  if (on === undefined) {
    return "skip"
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
  const known = Object.fromEntries(entries)
  if (spec === undefined) {
    return { known, needed: "every" }
  }
  // An object field that `on` does not give is as unknown as one the outer input does not have.
  if (unknown || spec.id.some((field) => !Object.hasOwn(known, field))) {
    return "skip"
  }
  return { known, needed: neededObject(spec, known) }
}
