import { isBadPackagePath, isPluginId, isSegment, manifestSchema } from "@extension-foundation/core"
import type { Problem } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { badReport } from "./execution.ts"
import type { Probed, Source, StepFinding } from "./probe.ts"
import type { PluginProject } from "./project.ts"

const closed = { additionalProperties: false }
const text = Type.String({ maxLength: 4096 })
export const reportEffects = Type.Array(Type.Enum(["fetch", "setTimeout", "setInterval"]))
export const reportProblem = Type.Object({
  code: Type.String({ pattern: "^[a-z][a-z0-9-]{0,99}$" }), at: text, message: text, fix: text,
}, closed)

const view = Type.Object({
  index: Type.Integer({ minimum: 1, maximum: 10000 }), styles: Type.Enum(["shared", "own", "frame"]),
}, closed)
const source = Type.Union([
  Type.Object({ kind: Type.Literal("contribution"), contribution: text, file: text, view: Type.Optional(view) }, closed),
  Type.Object({ kind: Type.Literal("step"), state: text, step: text, file: text }, closed),
])
const probed = Type.Union([
  Type.Object({ ok: Type.Literal(true), manifest: manifestSchema, sources: Type.Array(source), effects: reportEffects }, closed),
  Type.Object({ ok: Type.Literal(false), problems: Type.Array(reportProblem, { minItems: 1 }), effects: reportEffects }, closed),
])

interface StepReport { readonly findings: readonly StepFinding[]; readonly calls: readonly string[]; readonly checked: readonly string[] }
const stepReport = Type.Object({
  findings: Type.Array(Type.Object({
    state: text, step: text, file: text, message: text,
    code: Type.Enum(["step-shape", "step-example", "step-result", "step-one-way"]),
  }, closed)),
  calls: reportEffects,
  checked: Type.Array(text),
}, closed)

const bounded = (value: unknown, depth = 0): boolean => {
  if (depth > 128) return false
  if (typeof value === "number") return Number.isFinite(value)
  return value === null || typeof value !== "object" || Object.values(value).every((child: unknown) => bounded(child, depth + 1))
}

export type ProbeResult = { readonly reported: unknown } | { readonly problems: readonly Problem[] }

/** The marker separates console output. Only the parent's decoder decides what can be used. */
export function readReport(stdout: string, marker: string, at: string): ProbeResult {
  const start = stdout.indexOf(marker)
  if (start > 0 && stdout.at(start - 1) === "\n" && start === stdout.lastIndexOf(marker)) {
    try {
      const reported: unknown = JSON.parse(stdout.slice(start + marker.length))
      if (bounded(reported)) return { reported }
    } catch {
      // A broken frame carries no diagnostic text that the parent can trust.
    }
  }
  return { problems: [badReport(at)] }
}

export const isProbed = (value: unknown): value is Probed => Value.Check(probed, value)

export const stepPath = (state: string, name: string): string => `steps/${state}.${name}.js`

/** Independently derive the destinations from identities. No path in a child manifest is an instruction. */
export function destination(source: Source): string {
  if (source.kind === "step") return stepPath(source.state, source.step)
  return source.view === undefined ? `logic/${source.contribution}.js` : `views/${source.contribution}.${source.view.index}.web.js`
}

export function matchesProject(
  { manifest, sources }: Probed & { readonly ok: true }, project: PluginProject, imports: ReadonlySet<string>,
): boolean {
  if (manifest.files.length > 0 || !isPluginId(manifest.id) || manifest.version !== project.version
    || manifest.builtWith !== project.builtWith || (project.title !== undefined && manifest.title !== project.title)) return false
  for (const operation of manifest.opens.operations) {
    for (const reference of operation.contractReferences?.entries ?? []) {
      if ("local" in reference) continue
      const matches = (project.owners ?? []).filter((owner) => owner.package === reference.package && owner.version === reference.version &&
        owner.entry === reference.entry && owner.digest === reference.digest && JSON.stringify(owner.closure) === JSON.stringify(reference.closure))
      if (matches.length !== 1) return false
    }
  }
  const entries = new Map<string, Source>()
  for (const source of sources) {
    const path = destination(source)
    if (!imports.has(source.file) || entries.has(path) || isBadPackagePath(path)) return false
    if (source.kind === "step" ? !isSegment(source.state) : !isSegment(source.contribution)) return false
    entries.set(path, source)
  }
  for (const item of manifest.contributes) {
    const name = item.id.slice(manifest.id.length + 1)
    if (!item.id.startsWith(`${manifest.id}/`) || !isSegment(name)) return false
    if (item.file !== undefined && (item.file !== `logic/${name}.js` || !entries.delete(item.file))) return false
    for (const [index, entry] of (item.views ?? []).entries()) {
      const match = entries.get(`views/${name}.${index + 1}.web.js`)
      if (match?.kind !== "contribution" || match.view?.styles !== entry.styles || entry.web !== destination(match)
        || entry.shared !== undefined || entry.style !== undefined || entry.react !== undefined || entry.html) return false
      entries.delete(entry.web)
    }
  }
  for (const state of manifest.state) {
    const name = state.id.slice(manifest.id.length + 1)
    if (!state.id.startsWith(`${manifest.id}/`) || !isSegment(name)) return false
    for (const step of state.steps ?? []) {
      const source = entries.get(stepPath(name, step.name))
      if (step.oneWay !== undefined || source?.kind !== "step" || source.step !== step.name || step.file !== destination(source)) return false
      entries.delete(step.file)
    }
  }
  return entries.size === 0
}

export interface ExpectedStep { readonly state: string; readonly name: string; readonly file: string }

export const isStepReport = (value: unknown, expected: ReadonlyMap<string, ExpectedStep>): value is StepReport => {
  if (!Value.Check(stepReport, value)) return false
  const seen = new Set(value.checked)
  if (seen.size !== expected.size || seen.size !== value.checked.length || !value.checked.every((file) => expected.has(file))) return false
  return value.findings.every(({ file, state, step }) => {
    const match = expected.get(file)
    return match !== undefined && match.state === state && match.name === step
  })
}
