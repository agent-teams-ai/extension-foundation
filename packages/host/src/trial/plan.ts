import type { Json, Problem } from "@extension-foundation/core"
import type { TrialAction, TrialAnswerPlan, TrialPlan, TrialResponse } from "./types.ts"

export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const closed = (value: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(value).every((key) => keys.includes(key))
const code = (value: unknown): value is string => typeof value === "string" && /^[a-z][a-z0-9-]{0,99}$/u.test(value)
const id = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200

export function isJson(value: unknown, depth = 0): value is Json {
  if (depth > 64) { return false }
  if (value === null || typeof value === "boolean" || typeof value === "string") { return true }
  if (typeof value === "number") { return Number.isFinite(value) }
  if (Array.isArray(value)) { return value.every((entry: unknown) => isJson(entry, depth + 1)) }
  return record(value) && Object.values(value).every((entry) => isJson(entry, depth + 1))
}
const response = (value: unknown): value is TrialResponse => record(value)
  && ((closed(value, ["value"]) && "value" in value && isJson(value.value))
    || (closed(value, ["refusal"]) && code(value.refusal)))
const answer = (value: unknown): value is TrialAnswerPlan => response(value) || (record(value)
  && closed(value, ["sequence"]) && Array.isArray(value.sequence) && value.sequence.length > 0
  && value.sequence.every((entry: unknown) => response(entry)))

/** Same duration vocabulary as Host schedules, without wall-clock waiting. */
export function duration(text: unknown): number | undefined {
  const match = typeof text === "string" ? /^([1-9][0-9]{0,3})([mhd])$/u.exec(text) : null
  const [, count, unit] = match ?? []
  if (count === undefined || unit === undefined) { return undefined }
  return Number(count) * (unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000)
}
const action = (value: unknown): value is TrialAction => {
  if (!record(value) || (value.expect !== undefined && !code(value.expect))) { return false }
  if ("call" in value) { return closed(value, ["call", "input", "expect"]) && id(value.call) && isJson(value.input) }
  if ("emit" in value) { return closed(value, ["emit", "data", "expect"]) && id(value.emit) && isJson(value.data) }
  return closed(value, ["after", "expect"]) && typeof value.after === "string" && duration(value.after) !== undefined
}
const invalid = (at: string, message: string, fix: string): Problem => ({ code: "plan-invalid", at: `try.json${at}`, message, fix })
export type ParsedPlan = { readonly plan: TrialPlan } | { readonly problems: readonly Problem[] }

function readAnswers(value: unknown, problems: Problem[]) {
  const answers = new Map<string, TrialAnswerPlan>()
  if (value !== undefined) {
    if (!record(value)) { problems.push(invalid(".answers", "expected an object keyed by capability ID", "use an answers object")) }
    else { for (const [key, entry] of Object.entries(value)) {
      if (!id(key) || !answer(entry)) { problems.push(invalid(`.answers[${JSON.stringify(key)}]`,
        "expected exactly one value, refusal, or non-empty sequence of tagged responses", "use { value: ... }, { refusal: \"code\" } or { sequence: [...] }")) }
      else { answers.set(key, entry) }
    } }
  }
  return answers
}

/** Validate the entire plan before acquiring a Host or invoking any plugin code. */
export function readPlan(value: unknown = {}): ParsedPlan {
  if (!record(value) || !closed(value, ["answers", "settings", "permissions", "steps"])) {
    return { problems: [invalid("", "expected a plan with only answers, settings, permissions and steps", "remove unknown fields")] }
  }
  const problems: Problem[] = []
  const answers = readAnswers(value.answers, problems)
  const settings = new Map<string, Json>()
  if (value.settings !== undefined) {
    if (!record(value.settings)) { problems.push(invalid(".settings", "expected settings by name", "use an object of JSON values")) }
    else { for (const [key, entry] of Object.entries(value.settings)) {
      if (!id(key) || !isJson(entry)) { problems.push(invalid(`.settings[${JSON.stringify(key)}]`, "expected a JSON value", "use a finite JSON value")) }
      else { settings.set(key, entry) }
    } }
  }
  if (value.permissions !== undefined && value.permissions !== "yes" && value.permissions !== "ask") {
    problems.push(invalid(".permissions", "expected yes or ask", "choose yes for disposable session answers or ask to leave questions open"))
  }
  let steps: TrialAction[] | undefined
  if (value.steps !== undefined) {
    steps = []
    if (!Array.isArray(value.steps)) { problems.push(invalid(".steps", "expected a list of steps", "use an array")) }
    else { for (const [index, entry] of value.steps.entries()) {
      if (!action(entry)) { problems.push(invalid(`.steps[${index}]`, "expected one call/input, emit/data or after duration", "use one action and an optional expected refusal code")) }
      else { steps.push(entry) }
    } }
  }
  if (problems.length) { return { problems } }
  return { plan: { answers: Object.fromEntries(answers), settings: Object.fromEntries(settings), permissions: value.permissions === "ask" ? "ask" : "yes", ...(steps === undefined ? {} : { steps }) } }
}
