import { canonicalJson } from "../manifest/canonical-json.ts"
import type { Json, ManifestAction, NeedUse } from "../manifest/index.ts"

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

/** A secret, or a value that was not loaded, binds nothing. */
const isSecret = (value: unknown): boolean => isFields(value) && new Map(Object.entries(value)).get("secret") === true

function allows(use: NeedUse, input: unknown, outer: unknown, settings: Fields | undefined): boolean {
  // A limit (`only`) is judged by the decision about access, which has the schema of its owner.
  const { on } = use
  if (on === undefined || on === "every") {
    return true
  }
  const bindings = Object.entries(on)
  if (bindings.length === 0 || !isFields(input)) {
    return false
  }
  // Own fields only.
  const sent = new Map(Object.entries(input))
  const served = new Map(isFields(outer) ? Object.entries(outer) : [])
  const loaded = new Map(Object.entries(settings ?? {}))
  return bindings.every(([part, bound]) => {
    const from = typeof bound === "string" ? served : loaded
    const name = typeof bound === "string" ? bound : bound.setting
    return sent.has(part) && from.has(name) && !isSecret(from.get(name)) && sameJson(sent.get(part), from.get(name))
  })
}

/** Whether one of the `uses` of this target lets this input through, inside a run that serves `outer`. */
export function mayCall(
  uses: readonly NeedUse[],
  { target, input }: { readonly target: string; readonly input: unknown },
  outer: unknown,
  settings?: Readonly<Record<string, Json>>,
): boolean {
  return uses.some((use) => use.id === target && allows(use, input, outer, settings))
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
