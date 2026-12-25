import { canonicalJson } from "@extension-foundation/core"
import type { Json, ManifestAction, NeedUse } from "@extension-foundation/core"

type Fields = Readonly<Record<string, Json>>

const isJson = (value: unknown): value is Json =>
  value === null || ["boolean", "number", "string", "object"].includes(typeof value)

function isFields(value: unknown): value is Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false
  }
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** Equal canonical text; a value that has none equals nothing. */
function sameJson(left: unknown, right: unknown): boolean {
  if (!isJson(left) || !isJson(right)) {
    return false
  }
  try {
    return canonicalJson(left) === canonicalJson(right)
  } catch (error) {
    if (error instanceof TypeError) {
      return false
    }
    throw error
  }
}

function allows(use: NeedUse, input: unknown, outer: unknown): boolean {
  // The meaning of a limit needs the schema of its owner: refused until then.
  if (use.only !== undefined) {
    return false
  }
  const { on } = use
  if (on === undefined || on === "every") {
    return true
  }
  const bindings = Object.entries(on)
  if (bindings.length === 0 || !isFields(input) || !isFields(outer)) {
    return false
  }
  // Own fields only.
  const sent = new Map(Object.entries(input))
  const served = new Map(Object.entries(outer))
  // A `{ setting }` in place of a field name is refused until settings exist.
  return bindings.every(
    ([part, field]) =>
      typeof field === "string" && sent.has(part) && served.has(field) && sameJson(sent.get(part), served.get(field)),
  )
}

/** Whether one of the `uses` of this target lets this input through, inside a run that serves `outer`. */
export function mayCall(uses: readonly NeedUse[], target: string, input: unknown, outer: unknown): boolean {
  return uses.some((use) => use.id === target && allows(use, input, outer))
}

/** The input of the operation a run serves; `undefined` if it serves none. */
export function outerInputOf(action: ManifestAction, input: unknown): unknown {
  if (action === "add") {
    return undefined
  }
  if (action !== "observe") {
    return input
  }
  // An observer of an operation gets `{ input, output }`, a listener of an event `{ id, data }`.
  if (!isFields(input) || !Object.hasOwn(input, "output")) {
    return undefined
  }
  const { input: observed } = input
  return observed
}
