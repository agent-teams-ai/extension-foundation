import { canonicalJson } from "@extension-foundation/core"
import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import type { Declared } from "./touched.ts"

const MAXIMUM_BYTES = 1_048_576
const MAXIMUM_DEPTH = 16
const MAXIMUM_PATHS = 10

export const LONG_DEADLINE_MS = 300_000

export interface Refusal { readonly code: string; readonly retry: "after-grant" | "never" | "later"; readonly detail?: Json }
export interface Target extends Declared {
  readonly kind: "operation" | "capability"
  readonly input: JsonSchema
  readonly output: JsonSchema
  readonly long: boolean
  readonly effect: EffectKind
  readonly listed?: true
}

export const refusals = Object.freeze({
  cascade: { code: "cascade-limit", retry: "never" },
  unavailable: { code: "unavailable", retry: "never" },
  denied: { code: "denied", retry: "never" },
  timeout: { code: "timeout", retry: "later" },
  cancelled: { code: "cancelled", retry: "later" },
  failed: { code: "failed", retry: "never" },
  history: { code: "failed", retry: "later", detail: { reason: "history" } },
} satisfies Readonly<Record<string, Refusal>>)

const failed = (detail: Json): Refusal => ({ ...refusals.failed, detail })

const anyJson = Type.Unsafe<Json>({})

type Copy = { readonly value: Json } | { readonly problem: "not-json" | "too-large" }

/**
 * The value as it crosses the Host: JSON of a limited size, detached from what its sender still holds.
 * The sender is read once, so that what was measured is what goes on.
 */
function detached(value: Json): Copy {
  let text: string
  try {
    // Throws for everything that JSON.stringify would drop or change silently.
    text = canonicalJson(value)
  } catch {
    return { problem: "not-json" }
  }
  if (new TextEncoder().encode(text).byteLength > MAXIMUM_BYTES) {
    return { problem: "too-large" }
  }
  const copy: unknown = JSON.parse(text)
  return Value.Check(anyJson, copy) ? { value: copy } : { problem: "not-json" }
}

// The codes a plugin is told about; any other code of the application travels inside `failed`.
const seenByPlugins: ReadonlySet<string> = new Set(Object.values(refusals).map((refusal) => refusal.code))
  .add("limited")

/** A refusal the application made itself. Only the Host asks questions, so `after-grant` becomes `never`. */
export function applicationRefusal(code: string, retry: unknown, detail: Json | undefined): Refusal {
  const copy = detail === undefined ? undefined : detached(detail)
  const data = copy !== undefined && "value" in copy ? copy.value : undefined
  const again = retry === "later" ? "later" : "never"
  if (!seenByPlugins.has(code)) {
    return { code: "failed", retry: again, detail: data === undefined ? { code } : { code, detail: data } }
  }
  return data === undefined ? { code, retry: again } : { code, retry: again, detail: data }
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
