import { realpath } from "node:fs/promises"
import { manifestText, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { answerOf, problem } from "./answer.ts"
import type { Answer } from "./answer.ts"
import { logicBorder, missingContracts } from "./graph.ts"
import { buildOutput } from "./output.ts"
import { readProject } from "./project.ts"
import { describeInSandbox } from "./sandbox.ts"
import { typecheck } from "./typecheck.ts"
import { unusedNeeds } from "./unused.ts"

export interface Checked {
  readonly answer: Answer
  readonly built?: { readonly manifest: Manifest; readonly files: ReadonlyMap<string, Uint8Array> }
}

// For the compiler and for the import of the plugin, each.
const limitMs = 30_000

const refused = (problems: readonly Problem[], warnings: readonly Problem[]): Checked =>
  ({ answer: answerOf(problems, warnings) })

/** A file that did not build may not resolve here either; then its own problem is the answer. */
const graphProblems = async (folder: string, unbuilt: boolean): Promise<readonly Problem[]> => {
  try {
    return [...await missingContracts(folder, ["plugin.ts"]), ...await logicBorder(folder)]
  } catch (error) {
    if (!unbuilt) throw error
    return []
  }
}

const semver = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u

// The version becomes a part of the archive names.
export const isVersion = (text: string): boolean => semver.test(text)

/** Types first: nothing else means much for a plugin that does not compile. */
const inspect = async (folder: string): Promise<Checked> => {
  const project = await readProject(folder)
  if (!isVersion(project.version)) {
    return refused([problem("bad-shape", "package.json", `"${project.version}" is not a version`,
      "use <major>.<minor>.<patch>")], [])
  }
  const types = await typecheck(folder, limitMs)
  const untitled = project.title !== undefined ? [] : [problem("missing-title", "package.json",
    "there is no displayName, so the plugin is shown by its ID", "add displayName")]
  const warnings = [...types.warnings, ...untitled]
  if (types.problems.length > 0) return refused(types.problems, warnings)
  const described = await describeInSandbox({ folder, project, limitMs })
  if ("problems" in described) return refused(described.problems, warnings)
  const { manifest, sources } = described.probed
  const output = await buildOutput({ folder, manifest, sources })
  const complete = output.manifest
  const read = readManifest(new TextEncoder().encode(manifestText(complete)))
  // A file that was not built is missing from the manifest; its own problem says why.
  const unreadable = read.ok || output.problems.length > 0 ? [] : read.problems
  const unbuilt = output.problems.length > 0
  const problems = [...output.problems, ...unreadable, ...await graphProblems(folder, unbuilt)]
  const unused = unbuilt ? [] : await unusedNeeds({ folder, manifest: complete, sources, contracts: project.contracts })
  const noted = [...warnings, ...unused]
  if (problems.length > 0) return refused(problems, noted)
  return { answer: answerOf([], noted), built: { manifest: complete, files: output.files } }
}

export const inspectPlugin = async (folder: string): Promise<Checked> => inspect(await realpath(folder))

export async function checkPlugin({ folder }: { readonly folder: string }): Promise<Answer> {
  return (await inspectPlugin(folder)).answer
}
