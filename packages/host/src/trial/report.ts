import type { Json, Problem } from "@extension-foundation/core"
import type { TrialAnswer, TrialPlan, TrialStep } from "./types.ts"

const publicBytes = 256 * 1024 - 256 // Reserve framing and a newline.
const internalBytes = 10 * 1024 * 1024 - 4096 // Reserved for the first failure summary.
const sensitive = /secret|token|password|credential|authorization|cookie|api.?key/iu
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value))

/** Report data is separate from the values validated and delivered by the Host. */
export const safe = (value: Json): Json => {
  if (Array.isArray(value)) { return value.map(safe) }
  if (typeof value !== "object" || value === null) { return value }
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, sensitive.test(key) ? "[redacted]" : safe(entry)]))
}

export function collection() {
  let size = 0
  let omitted = 0
  const take = <T>(value: T): T | undefined => {
    const cost = bytes(value)
    if (size + cost > internalBytes) { omitted++; return undefined }
    size += cost
    return value
  }
  return { take, omitted: () => omitted }
}

/** Drop whole optional entries, then successful steps. Preserve the first failure and its code. */
export interface Retention { readonly entries: number; readonly steps: number; readonly ok: boolean }

export function trialAnswer(
  plan: TrialPlan, steps: readonly TrialStep[], problems: readonly Problem[] = [], lost: Retention = { entries: 0, steps: 0, ok: true },
): TrialAnswer {
  const issues = problems.slice(0, 100).map(({ code, at, message, fix }) => ({ code: code.slice(0, 200), at: at.slice(0, 200), message: message.slice(0, 200), fix: fix.slice(0, 200) }))
  let entries = lost.entries + Math.max(0, problems.length - issues.length)
  let omittedSteps = lost.steps
  const kept = steps.map((entry) => ({ ...entry, questions: [...entry.questions], capabilities: [...entry.capabilities],
    state: [...entry.state], diagnostics: [...entry.diagnostics] }))
  const result = (): TrialAnswer => ({
    ok: lost.ok && problems.length === 0 && steps.every((step) => step.ok), complete: entries === 0 && omittedSteps === 0,
    problems: issues, warnings: [], steps: kept, omitted: { steps: omittedSteps, entries },
    profile: "trusted-local-project", permissions: plan.permissions === "yes" ? "simulated-session" : "ask",
  })
  for (const step of kept.toReversed()) {
    for (const list of [step.diagnostics, step.state, step.capabilities, step.questions]) {
      while (bytes(result()) > publicBytes && list.length) { list.pop(); entries++ }
    }
    if (bytes(result()) > publicBytes && step.value !== undefined) { delete step.value; entries++ }
    if (bytes(result()) > publicBytes && step.detail !== undefined) { delete step.detail; entries++ }
  }
  const firstFailure = kept.find((step) => !step.ok)
  while (bytes(result()) > publicBytes) {
    const at = kept.findLastIndex((step) => step !== firstFailure)
    if (at < 0) { break }
    kept.splice(at, 1); omittedSteps++
  }
  return result()
}
