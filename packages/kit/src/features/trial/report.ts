import { Type } from "typebox"
import { Compile } from "typebox/compile"
import type { TryAnswer } from "./types.ts"

const closed = { additionalProperties: false }
const text = Type.String({ maxLength: 200 })
const json = Type.Unknown()
const problem = Type.Object({ code: text, at: Type.String({ maxLength: 1000 }), message: Type.String({ maxLength: 1000 }), fix: Type.String({ maxLength: 1000 }) }, closed)
const step = Type.Object({
  ok: Type.Boolean(), at: text, value: Type.Optional(json), code: Type.Optional(text), fix: Type.Optional(text), detail: Type.Optional(json),
  questions: Type.Array(Type.Object({ target: text, effect: Type.Enum(["read", "change", "send", "run"]), object: json, sends: Type.Optional(Type.Array(text)) }, closed)),
  capabilities: Type.Array(Type.Object({ id: text, input: json, answered: Type.Enum(["plan", "sample"]) }, closed)),
  state: Type.Array(Type.Object({ state: text, value: json }, closed)), diagnostics: Type.Array(json),
}, closed)
const answer = Compile(Type.Object({
  ok: Type.Boolean(), complete: Type.Boolean(), problems: Type.Array(problem), warnings: Type.Array(problem), steps: Type.Array(step),
  omitted: Type.Object({ steps: Type.Integer({ minimum: 0 }), entries: Type.Integer({ minimum: 0 }) }, closed),
  profile: Type.Literal("trusted-local-project"), permissions: Type.Enum(["simulated-session", "ask"]),
}, closed))

const isAnswer = (value: unknown): value is TryAnswer => answer.Check(value)

export function readTrialReport(stdout: string, marker: string): TryAnswer | undefined {
  const first = stdout.indexOf(marker)
  if (first < 0 || stdout.indexOf(marker, first + marker.length) >= 0 || stdout.slice(0, first).trim() !== "") return undefined
  const text = stdout.slice(first + marker.length).trim()
  if (Buffer.byteLength(stdout) > 256 * 1024) return undefined
  try {
    const value: unknown = JSON.parse(text)
    if (!isAnswer(value)) return undefined
    // A claimed success cannot hide a failed step or a reported problem.
    if (value.ok && (value.problems.length > 0 || value.steps.some((entry) =>
      typeof entry !== "object" || entry === null || !("ok" in entry) || entry.ok !== true))) return undefined
    return value
  } catch { return undefined }
}
