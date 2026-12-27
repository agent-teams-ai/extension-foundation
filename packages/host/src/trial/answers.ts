import { CallError } from "@extension-foundation/core"
import type { Json, JsonSchema, Problem } from "@extension-foundation/core"
import { Value } from "typebox/value"
import type { CapabilityInfo } from "../features/access/contracts/capabilities.ts"
import type { TrialAnswerPlan, TrialPlan, TrialResponse } from "./types.ts"
import { isJson } from "./plan.ts"

const responses = (answer: TrialAnswerPlan): readonly TrialResponse[] => "sequence" in answer ? answer.sequence : [answer]

/** Samples are permitted for ordinary capabilities, never for HTTP. Every generated value is checked. */
export function sample(schema: JsonSchema): Json | undefined {
  const { examples, default: initial } = schema
  for (const value of Array.isArray(examples) ? examples : []) { if (isJson(value) && Value.Check(schema, value)) { return value } }
  if (initial !== undefined && Value.Check(schema, initial)) { return initial }
  try {
    const value: unknown = Value.Create(schema)
    if (isJson(value) && Value.Check(schema, value)) { return value }
  } catch { /* A schema with ambiguous constraints can require an explicit plan. */ }
  // Manifests carry plain JSON Schema, without TypeBox's native creation metadata.
  // These ordinary JSON candidates are examples only: the complete schema remains the gate.
  const candidates: readonly Json[] = [null, false, 0, "", [], {}]
  return candidates.find((value) => Value.Check(schema, value))
}

export function answerProblems(plan: TrialPlan, capabilities: readonly CapabilityInfo[]): readonly Problem[] {
  return Object.entries(plan.answers).flatMap(([id, answer]) => {
    const info = capabilities.find((entry) => entry.id === id)
    const at = `try.json.answers[${JSON.stringify(id)}]`
    if (info === undefined) { return [{ code: "plan-capability", at, message: "this capability is not in the installed contracts", fix: "use describe to find an installed capability" }] }
    return responses(answer).flatMap((entry, index) => "value" in entry && !Value.Check(info.output, entry.value)
      ? [{ code: "plan-output", at: `${at}[${index}]`, message: "the response does not fit the capability output", fix: "supply a value matching the described output schema" }] : [])
  })
}

export function answerSource(plan: TrialPlan, infos: readonly CapabilityInfo[]) {
  const positions = new Map<string, number>()
  const supplied = new Map(Object.entries(plan.answers))
  return (id: string): { readonly value: Json; readonly answered: "plan" | "sample" } => {
    const answer = supplied.get(id)
    if (answer !== undefined) {
      const choices = responses(answer)
      const index = positions.get(id) ?? 0
      positions.set(id, index + 1)
      const entry = choices.at(Math.min(index, choices.length - 1))
      if (entry === undefined) { throw new CallError("failed", "never", { reason: "plan-invalid" }) }
      if ("refusal" in entry) { throw new CallError(entry.refusal, "never") }
      return { value: entry.value, answered: "plan" }
    }
    if (id === "host/http.request") { throw new CallError("denied", "never", { reason: "no-answer-in-plan" }) }
    const info = infos.find((entry) => entry.id === id)
    const value = info === undefined ? undefined : sample(info.output)
    if (value === undefined) { throw new CallError("failed", "never", { reason: "sample-missing", capability: id }) }
    return { value, answered: "sample" }
  }
}
