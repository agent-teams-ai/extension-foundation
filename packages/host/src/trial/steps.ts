import type { Json, Manifest } from "@extension-foundation/core"
import { CallError } from "@extension-foundation/core"
import { randomUUID } from "node:crypto"
import type { Effect } from "effect"
import { TestClock } from "effect/testing"
import type { CapabilityInfo } from "../features/access/contracts/capabilities.ts"
import type { Area } from "../features/commands/contracts/host.ts"
import { HostError } from "../features/commands/contracts/host-error.ts"
import type { Subject } from "../features/installations/contracts/subject.ts"
import type { TrialJournal } from "./journal.ts"
import { duration } from "./plan.ts"
import { approve, questions } from "./permissions.ts"
import { safe } from "./report.ts"
import type { TrialAction, TrialPlan, TrialStep } from "./types.ts"

export interface StepEnvironment {
  readonly area: Area
  readonly owner: Subject
  readonly manifests: readonly Manifest[]
  readonly infos: readonly CapabilityInfo[]
  readonly plan: TrialPlan
  readonly seen: TrialJournal
  readonly clock: (work: Effect.Effect<void, never, TestClock.TestClock>) => Promise<void>
  readonly finished: { readonly read: () => readonly string[]; readonly reset: () => void }
}
export const refused = (error: unknown): { readonly code: string; readonly detail?: Json } => error instanceof HostError || error instanceof CallError
  ? { code: error.code, ...(error.detail === undefined ? {} : { detail: safe(error.detail) }) } : { code: "trial-failed" }

export async function runStep(env: StepEnvironment, action: TrialAction, at: string, work?: () => Promise<void>): Promise<TrialStep> {
  const { seen, area, owner } = env
  seen.begin(); env.finished.reset()
  let result: { value?: Json; code?: string; detail?: Json } = {}
  let approved: readonly Json[] = []
  try {
    if (env.plan.permissions === "yes") { approved = await approve(area, owner, env.manifests, { action, infos: env.infos }) }
    if (work) { await work() }
    else if ("call" in action) { result = { value: safe(await area.call(action.call, action.input, owner)) } }
    else if ("emit" in action) { await area.emit(action.emit, action.data, { eventId: randomUUID(), by: owner }) }
    else { await env.clock(TestClock.adjust(duration(action.after) ?? 0)) }
    await env.clock(TestClock.adjust(0))
    const failed = env.finished.read().find((code) => code !== "done")
    if (failed !== undefined) { result = { ...result, code: failed } }
  } catch (error) { result = refused(error) }
  const ok = action.expect === undefined ? result.code === undefined : result.code === action.expect
  if (action.expect !== undefined && !ok) { result = { ...result, code: "expectation-mismatch",
    detail: { expected: action.expect, actual: result.code ?? "done", ...(result.detail === undefined ? {} : { detail: result.detail }) } } }
  const diagnostics = [...approved.map((grants): Json => ({ code: "simulated-session-grants", grants })),
    ...(await area.diagnostics()).map((entry): Json => ({ code: entry.code, ...(entry.contribution !== undefined ? { contribution: entry.contribution } : {}) }))]
  const fix = result.code === undefined ? {} : { fix: "check this step, its permissions and the matching answer in try.json" }
  return { ok, at, ...result, ...fix, ...seen.observations(), questions: await questions(area, owner), diagnostics }
}
