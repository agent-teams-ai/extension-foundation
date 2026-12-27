import type { Json } from "@extension-foundation/core"
import type { TrialStep } from "./types.ts"
import { collection, safe } from "./report.ts"

const failureSummary = (step: TrialStep): TrialStep => {
  const detail = step.detail !== undefined && Buffer.byteLength(JSON.stringify(step.detail)) <= 1024 ? { detail: step.detail } : {}
  return { ok: false, at: step.at.slice(0, 200), code: (step.code ?? "step-failed").slice(0, 200),
    fix: (step.fix ?? "check this step and its plan").slice(0, 200), ...detail, questions: [], capabilities: [], state: [], diagnostics: [] }
}

export function journal() {
  const budget = collection()
  const steps: TrialStep[] = []
  let allOk = true
  let firstFailure = false
  let omittedSteps = 0
  const retain = (step: TrialStep) => {
    allOk = allOk && step.ok
    const first = !step.ok && !firstFailure
    firstFailure = firstFailure || !step.ok
    const kept = budget.take(step)
    if (kept) { steps.push(kept) }
    else if (first) { steps.push(failureSummary(step)) }
    else { omittedSteps++ }
  }
  const retention = () => ({ entries: budget.omitted(), steps: omittedSteps, ok: allOk })
  let capabilities: TrialStep["capabilities"][number][] = []
  let state: TrialStep["state"][number][] = []
  const addCapability = (id: string, input: Json, answered: "plan" | "sample") => {
    const entry = budget.take({ id, input: safe(input), answered })
    if (entry) { capabilities.push(entry) }
  }
  const changed = (name: string, value: Json) => {
    const entry = budget.take({ state: name, value: safe(value) })
    if (entry) { state.push(entry) }
  }
  const begin = () => { capabilities = []; state = [] }
  const observations = () => ({ capabilities: [...capabilities], state: [...state] })
  return { retain, retention, steps: () => steps, begin, changed, addCapability, observations, take: budget.take, omitted: budget.omitted }
}
export type TrialJournal = ReturnType<typeof journal>
