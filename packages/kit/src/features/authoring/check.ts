import { realpath } from "node:fs/promises"
import { isVersion, manifestText, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { localContractProblems } from "../packing/index.ts"
import { answerOf, problem } from "./answer.ts"
import type { Answer } from "./answer.ts"
import { againstArchive } from "./data-changes.ts"
import { badReport, executionProblem, processFailure } from "./execution.ts"
import type { ProjectExecution } from "./execution.ts"
import { logicBorder, missingContracts } from "./graph.ts"
import { buildOutput } from "./output.ts"
import { readProject } from "./project.ts"
import type { Source, StepFinding } from "./probe.ts"
import { destination } from "./reports.ts"
import { describeInSandbox, runStepsInSandbox } from "./sandbox.ts"
import { typecheck } from "./typecheck.ts"
import { ownerInputs } from "./owner-inputs.ts"
import { unusedNeeds } from "./unused.ts"

export interface Checked {
  readonly answer: Answer
  readonly built?: { readonly manifest: Manifest; readonly files: ReadonlyMap<string, Uint8Array> }
}

// For the compiler and for the import of the plugin, each.
const limitMs = 30_000

const refused = (problems: readonly Problem[], warnings: readonly Problem[]): Checked =>
  ({ answer: answerOf(problems, warnings) })

const stepFix = (code: StepFinding["code"]): string => {
  switch (code) {
    case "step-shape": return "export default defineStep({ up, down, examples })"
    case "step-example": return "make down give back what up was given, or set down to \"not-possible\""
    case "step-result": return "make the steps end in a value that the schema of the state accepts"
    case "step-one-way": return "write down, if the old shape can hold the new data"
  }
}

interface Judged { readonly manifest: Manifest; readonly problems: readonly Problem[]; readonly warnings: readonly Problem[] }

/** Runs the examples of the steps; a step without a way back says so in the manifest. */
const judgeSteps = async (
  manifest: Manifest, sources: readonly Source[], files: ReadonlyMap<string, Uint8Array>, execution: ProjectExecution,
): Promise<Judged> => {
  const states = manifest.state.flatMap(({ id, value, steps }) => steps === undefined ? [] : [{ state: id, schema: value, steps }])
  if (states.length === 0) return { manifest, problems: [], warnings: [] }
  const result = await runStepsInSandbox({ ...execution, states, files, limitMs })
  if ("problems" in result) return { manifest, problems: result.problems, warnings: [] }
  const written = new Map<string, string>(sources.flatMap((source) =>
    source.kind === "step" ? [[destination(source), source.file] as const] : []))
  const found = result.findings.map(({ code, state, step, file, message }) =>
    problem(code, written.get(file) ?? file, `state "${state}", step "${step}": ${message}`, stepFix(code)))
  const oneWay = new Set(result.findings.filter(({ code }) => code === "step-one-way").map(({ state, step }) => `${state}/${step}`))
  const state = manifest.state.map((entry) => entry.steps === undefined ? entry : {
    ...entry,
    steps: entry.steps.map((step) => oneWay.has(`${entry.id}/${step.name}`) ? { ...step, oneWay: true as const } : step),
  })
  return {
    manifest: { ...manifest, state },
    problems: found.filter(({ code }) => code !== "step-one-way"),
    warnings: found.filter(({ code }) => code === "step-one-way"),
  }
}

/** A file that did not build may not resolve here either; then its own problem is the answer. */
const graphProblems = async (folder: string, unbuilt: boolean, steps: readonly string[]): Promise<readonly Problem[]> => {
  try {
    return [...await missingContracts(folder, ["plugin.ts"]), ...await logicBorder(folder, steps)]
  } catch (error) {
    if (!unbuilt) throw error
    return []
  }
}

/** Types first: nothing else means much for a plugin that does not compile. */
const inspect = async (folder: string, execution: ProjectExecution): Promise<Checked> => {
  const project = await readProject(folder)
  if (!isVersion(project.version)) {
    return refused([problem("bad-shape", "package.json", `"${project.version}" is not a version`,
      "use <major>.<minor>.<patch>")], [])
  }
  const types = await typecheck(folder, limitMs, execution.signal)
  const untitled = project.title !== undefined ? [] : [problem("missing-title", "package.json",
    "there is no displayName, so the plugin is shown by its ID", "add displayName")]
  const warnings = [...types.warnings, ...untitled]
  if (types.problems.length > 0) return refused(types.problems, warnings)
  // Check the recorded archive before using it as an owner; retain the later check for changes during the probe.
  const initialContracts = await localContractProblems(folder)
  if (initialContracts.length > 0) return refused(initialContracts, warnings)
  let owners: Awaited<ReturnType<typeof ownerInputs>>
  try {
    owners = await ownerInputs(folder)
  } catch (error) {
    return refused([problem("owner-input-invalid", "contract.ts", error instanceof Error ? error.message : "the owner input cannot be read",
      "install the exact public owner contracts and retry")], warnings)
  }
  const described = await describeInSandbox({ ...execution, folder, project: { ...project, owners }, limitMs })
  if ("problems" in described) return refused(described.problems, warnings)
  const { manifest, sources } = described.probed
  const output = await buildOutput({ folder, manifest, sources })
  const unbuilt = output.problems.length > 0
  if (unbuilt && output.problems.some(({ code }) => code === "bad-report")) return refused(output.problems, warnings)
  if (!unbuilt) {
    const prepared = readManifest(new TextEncoder().encode(manifestText(output.manifest)))
    if (!prepared.ok) return refused(prepared.problems, warnings)
    if (prepared.ignored.length) return refused([badReport("plugin.ts")], warnings)
  }
  const steps = sources.flatMap((source) => source.kind === "step" ? [source.file] : [])
  const graph = [...output.problems, ...await graphProblems(folder, unbuilt, steps)]
  // A step that breaks the border may not even load, so its examples run only when nothing else is wrong.
  const judged = graph.length > 0 ? { manifest: output.manifest, problems: [], warnings: [] }
    : await judgeSteps(output.manifest, sources, output.files, execution)
  const complete = judged.manifest
  const read = readManifest(new TextEncoder().encode(manifestText(complete)))
  // A file that was not built is missing from the manifest; its own problem says why.
  const unreadable = read.ok || unbuilt ? [] : read.problems
  const problems = [...graph, ...judged.problems, ...unreadable]
  const unused = unbuilt ? [] : await unusedNeeds({ folder, manifest: complete, sources, contracts: project.contracts })
  const noted = [...warnings, ...judged.warnings, ...unused]
  if (problems.length === 0 && !execution.signal?.aborted) problems.push(...await localContractProblems(folder))
  try {
    if (JSON.stringify(owners) !== JSON.stringify(await ownerInputs(folder))) {
      problems.push(problem("owner-changed", "contract.ts", "a public owner changed during description", "retry after pinning the owner package"))
    }
  } catch {
    problems.push(problem("owner-changed", "contract.ts", "a public owner changed or became unreadable", "retry after pinning the owner package"))
  }
  const stopped = executionProblem(execution)
  if (stopped) return refused([stopped], noted)
  if (problems.length > 0) return refused(problems, noted)
  return { answer: answerOf([], noted), built: { manifest: complete, files: output.files } }
}

export interface CheckRequest extends ProjectExecution { readonly folder: string; readonly against?: string | undefined }

export async function inspectPlugin({ folder, trustProject, signal }: CheckRequest): Promise<Checked> {
  const execution = { trustProject, signal }
  const refusal = executionProblem(execution)
  if (refusal) return refused([refusal], [])
  try {
    return await inspect(await realpath(folder), execution)
  } catch (error) {
    return refused([processFailure(error, "tsconfig.json")], [])
  }
}

export async function checkPlugin(request: CheckRequest): Promise<Answer> {
  const checked = await inspectPlugin(request)
  if (request.against === undefined || checked.built === undefined) return checked.answer
  const compared = await againstArchive(request.against, checked.built.manifest)
  const stopped = executionProblem(request)
  const answer = answerOf(stopped ? [stopped] : [...checked.answer.problems, ...compared.problems],
    [...checked.answer.warnings, ...compared.warnings])
  return { ...answer, complete: answer.complete && checked.answer.complete }
}
