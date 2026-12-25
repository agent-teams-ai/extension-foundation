import { canonicalJson } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Value } from "typebox/value"

const MAXIMUM_BYTES = 1_048_576
const MAXIMUM_DEPTH = 16
const MAXIMUM_PATHS = 10

export const LONG_DEADLINE_MS = 300_000

export interface Refusal { readonly code: string; readonly retry: "never" | "later"; readonly detail?: Json }
export interface Target {
  readonly kind: "operation" | "capability"
  readonly input: JsonSchema
  readonly output: JsonSchema
  readonly long: boolean
}

export const refusals = Object.freeze({
  cascade: { code: "cascade-limit", retry: "never" },
  unavailable: { code: "unavailable", retry: "never" },
  denied: { code: "denied", retry: "never" },
  timeout: { code: "timeout", retry: "later" },
  cancelled: { code: "cancelled", retry: "later" },
  failed: { code: "failed", retry: "never" },
} satisfies Readonly<Record<string, Refusal>>)

const failed = (detail: Json): Refusal => ({ ...refusals.failed, detail })

type Copy = { readonly value: Json } | { readonly problem: "not-json" | "too-large" }

/** The value as it crosses the Host: JSON of a limited size, detached from what its sender still holds. */
function detached(value: Json): Copy {
  try {
    // Throws for everything that JSON.stringify would drop or change silently.
    const bytes = new TextEncoder().encode(canonicalJson(value)).byteLength
    if (bytes > MAXIMUM_BYTES) {
      return { problem: "too-large" }
    }
  } catch {
    return { problem: "not-json" }
  }
  return { value: structuredClone(value) }
}

type Admission = { readonly refusal: Refusal } | { readonly input: Json; readonly target: Target }

/** Steps 1 to 4 of a call, in their order: size, depth, target, input schema. */
export function admit(value: Json, depth: number, find: () => Target | undefined): Admission {
  const copy = detached(value)
  if ("problem" in copy) {
    return { refusal: failed({ reason: copy.problem }) }
  }
  if (depth > MAXIMUM_DEPTH) {
    return { refusal: refusals.cascade }
  }
  const target = find()
  if (target === undefined) {
    return { refusal: refusals.unavailable }
  }
  if (!Value.Check(target.input, copy.value)) {
    const paths = Value.Errors(target.input, copy.value).slice(0, MAXIMUM_PATHS).map((error) => error.instancePath || "/")
    return { refusal: failed({ reason: "invalid-input", paths }) }
  }
  return { input: copy.value, target }
}

/** Step 7: the answer of the owner of the target. */
export function checkOutput(value: Json, schema: JsonSchema): { readonly value: Json } | { readonly refusal: Refusal } {
  const copy = detached(value)
  return "value" in copy && Value.Check(schema, copy.value)
    ? copy
    : { refusal: failed({ reason: "invalid-output" }) }
}
