import { randomUUID } from "node:crypto"
import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, extname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import type { BuildOptions, Metafile, Plugin as BuildPlugin } from "esbuild"
import { isBadPackagePath, isPluginId, isSegment } from "@extension-foundation/core"
import type { Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import type { PluginProject } from "./project.ts"
import { badReport, executionProblem, processFailure } from "./execution.ts"
import type { ProjectExecution } from "./execution.ts"
import { isProbed, isStepReport, matchesProject, readReport, stepPath } from "./reports.ts"
import type { ExpectedStep, ProbeResult } from "./reports.ts"
import { runNode } from "./process.ts"
import { matchesOwnerRuntime } from "./owner-runtime-graph.ts"
import type { NodeRun } from "./process.ts"
import type { Probed, StepFinding, StepsOfState } from "./probe.ts"

export interface Sandbox extends ProjectExecution { readonly folder: string; readonly project: PluginProject; readonly limitMs: number }

// The siblings are sources when the kit runs from its sources and compiled files when it is installed.
const sibling = (name: string): string => fileURLToPath(new URL(`./${name}${extname(import.meta.url)}`, import.meta.url))

const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false)

/** Every relative `import()` of the plugin becomes a module that only holds the path it asked for. */
const loaders = (folder: string, imports: Set<string>): BuildPlugin => ({
  name: "kit-loaders",
  setup: (builder) => {
    builder.onResolve({ filter: /^\./ }, async ({ kind, importer, path }) => {
      if (kind !== "dynamic-import" || importer.includes("node_modules")) return undefined
      // The file that the path means, also without an extension.
      const found = await builder.resolve(path, { resolveDir: dirname(importer), kind: "import-statement" })
      const file = found.errors.length === 0 ? found.path : resolve(dirname(importer), path)
      const source = relative(folder, file).replaceAll("\\", "/")
      imports.add(source)
      return { path: source, namespace: "kit-load" }
    })
    builder.onLoad({ filter: /.*/, namespace: "kit-load" }, ({ path }) =>
      ({ contents: `export default ${JSON.stringify({ kitLoad: path })}`, loader: "js" }))
  },
})

const entryOf = async ({ folder, project }: Sandbox, marker: string): Promise<string> => {
  const modules = []
  for (const name of ["contract", "state"]) {
    if (await exists(join(folder, `${name}.ts`))) modules.push(name)
  }
  const { version, title, builtWith, installed, owners = [] } = project
  const identity = { version, builtWith, title: title ?? "" }
  return [
    `import { report } from ${JSON.stringify(sibling("probe"))}`,
    ...modules.map((name) => `import * as ${name} from "./${name}.ts"`),
    ...owners.map((owner, index) => `import * as $owner${index} from ${JSON.stringify(owner.entry)}`),
    `import plugin from "./plugin.ts"`,
    `await report({`,
    `  plugin, definitions: [${modules.map((name) => `...Object.entries(${name})`).join(", ")}],`,
    `  owners: [${owners.map(({ runtime: _runtime, ...owner }, index) => `({ ...${JSON.stringify(owner)}, exports: $owner${index} })`).join(", ")}],`,
    `  ...${JSON.stringify({ identity, installed, marker })},`,
    `})`,
  ].join("\n")
}

/** One script that runs without `node_modules` and records what it is not allowed to do. */
const bundle = async (folder: string, contents: string, out: string, options: BuildOptions = {}): Promise<Metafile["inputs"]> => {
  const result = await build({
    ...options,
    stdin: { contents, resolveDir: folder, loader: "ts", sourcefile: "kit-probe.ts" },
    bundle: true, preserveSymlinks: true, format: "esm", platform: "node", outfile: out, absWorkingDir: folder, logLevel: "silent",
    banner: { js: "import { createRequire } from \"node:module\"; const require = createRequire(import.meta.url);" },
    inject: [sibling("guard")], metafile: true,
  })
  return result.metafile.inputs
}

/** Defense in depth for cooperating projects. Node permissions do not contain untrusted code. */
const execute = (
  directory: string, script: string, { limitMs, readable = [], onTimeout, signal }: Pick<NodeRun, "limitMs" | "onTimeout" | "signal"> & { readonly readable?: readonly string[] },
) => runNode({
  args: ["--permission", ...[directory, ...readable].map((path) => `--allow-fs-read=${path}`), script],
  cwd: directory, limitMs, signal, ...(onTimeout === undefined ? {} : { onTimeout }),
})

const inDirectory = async <T>(use: (directory: string) => Promise<T>): Promise<T> => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "kit-check-")))
  try {
    return await use(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** What is imported, as the problems of the import name it. */
export interface Imported { readonly at: string; readonly subject: string; readonly files: string }

const plugin: Imported = { at: "plugin.ts", subject: "the plugin", files: "plugin.ts, contract.ts and state.ts" }

const loadFailed = (message: string, { at, files }: Imported = plugin): Problem =>
  problem("load-failed", at, message, `make importing ${files} work without doing anything`)

const effectAtImport = (what: string, { at, subject }: Imported = plugin): Problem => problem("effect-at-import", at,
  `importing ${subject} ${what}`, "move network, timers and writing into the functions that run")

export type SandboxResult =
  | { readonly probed: Probed & { readonly ok: true } }
  | { readonly problems: readonly Problem[] }

/** A script that imports code of the folder and reports, as JSON after the marker, what it found. */
export interface ProbeRun extends Imported, ProjectExecution {
  readonly folder: string
  readonly limitMs: number
  /** `effects` is the module whose `effects` lists what the imported code tried to do. */
  readonly entry: (marker: string, effects: string) => string | Promise<string>
  readonly checkGraph?: (inputs: Metafile["inputs"]) => boolean
}

const run = async (probe: ProbeRun, directory: string, imports: Set<string>): Promise<ProbeResult> => {
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "probe.mjs")
  const contents = await probe.entry(marker, sibling("guard"))
  const inputs = await bundle(probe.folder, contents, script, { plugins: [loaders(probe.folder, imports)] })
  if (probe.checkGraph !== undefined && !probe.checkGraph(inputs)) {
    return { problems: [problem("owner-graph-mismatch", probe.at, "the sandbox resolved a different owner graph", "pin the same owner dependencies and retry")] }
  }
  const result = await execute(directory, script, { limitMs: probe.limitMs, readable: [probe.folder], signal: probe.signal })
  if (result === undefined) {
    return { problems: [loadFailed(`importing ${probe.subject} did not end within ${probe.limitMs / 1000} seconds`, probe)] }
  }
  if (result.exitCode === 0) return readReport(result.stdout, marker, probe.at)
  if (result.stdout.includes(marker)) return { problems: [badReport(probe.at)] }
  if (result.stderr.includes("ERR_ACCESS_DENIED")) {
    return { problems: [effectAtImport("tried to reach what a plugin may not reach", probe)] }
  }
  return { problems: [loadFailed(`the process ended with ${result.exitCode ?? "a signal"}`, probe)] }
}

/** Bundle only after the caller has admitted this project and its dependencies. */
export async function runProbe(probe: ProbeRun, imports = new Set<string>()): Promise<ProbeResult> {
  const refusal = executionProblem(probe)
  if (refusal) return { problems: [refusal] }
  try {
    return await inDirectory((directory) => run(probe, directory, imports))
  } catch (error) {
    if (error instanceof Error && "errors" in error) return { problems: [loadFailed("could not bundle the import", probe)] }
    return { problems: [processFailure(error, probe.at)] }
  }
}

export async function describeInSandbox(sandbox: Sandbox): Promise<SandboxResult> {
  const { folder, limitMs, trustProject, signal } = sandbox
  const imports = new Set<string>()
  const guard = sibling("guard")
  const checkGraph = (inputs: Metafile["inputs"]): boolean => (sandbox.project.owners ?? []).every((owner) =>
    matchesOwnerRuntime(owner.runtime, inputs, guard))
  const result = await runProbe({ ...plugin, folder, limitMs, trustProject, signal, checkGraph, entry: (marker) => entryOf(sandbox, marker) }, imports)
  if ("problems" in result) return result
  const probed = result.reported
  if (!isProbed(probed)) return { problems: [badReport(plugin.at)] }
  const effects = probed.effects.length === 0 ? [] : [effectAtImport(`called ${[...new Set(probed.effects)].join(", ")}`)]
  if (!probed.ok) return { problems: [...probed.problems, ...effects] }
  if (!matchesProject(probed, sandbox.project, imports)) return { problems: [badReport(plugin.at)] }
  return effects.length === 0 ? { probed } : { problems: effects }
}

export type StepsResult =
  | { readonly findings: readonly StepFinding[] }
  | { readonly problems: readonly Problem[] }

export interface Stepped extends ProjectExecution {
  readonly states: readonly (Omit<StepsOfState, "steps"> & { readonly steps: readonly { readonly name: string; readonly file: string }[] })[]
  readonly files: ReadonlyMap<string, Uint8Array>
  readonly limitMs: number
}

/** A process without an answer ended in the step that it named last. */
const unanswered = (stdout: string, marker: string, states: Stepped["states"]): StepsResult => {
  const nothing: StepsResult = { problems: [loadFailed("running the steps gave no answer")] }
  const at = stdout.lastIndexOf(`${marker}at:`)
  if (at < 0) return nothing
  const [line = ""] = stdout.slice(at + marker.length + 3).split("\n")
  if (!/^\d+\.\d+$/u.test(line)) return nothing
  const [stateAt = -1, stepAt = -1] = line.split(".").map(Number)
  const state = states.at(stateAt)
  const step = state?.steps.at(stepAt)
  if (state === undefined || step === undefined) return nothing
  return { findings: [{
    code: "step-example", state: state.state, step: step.name, file: step.file,
    message: "it never ends or waits for something that never happens",
  }] }
}

/** The program that runs the steps: every built file is imported under its own literal path. */
const stepsEntry = (states: Stepped["states"], marker: string): string => {
  const step = ({ name, file }: Stepped["states"][number]["steps"][number]): string =>
    `{ name: ${JSON.stringify(name)}, file: ${JSON.stringify(file)}, load: () => import(${JSON.stringify(`./${file}`)}) }`
  const written = states.map(({ state, schema, steps }) =>
    `{ state: ${JSON.stringify(state)}, schema: ${JSON.stringify(schema)}, steps: [${steps.map(step).join(", ")}] }`)
  return [
    `import { runSteps } from ${JSON.stringify(sibling("probe"))}`,
    `await runSteps({ marker: ${JSON.stringify(marker)}, states: [${written.join(", ")}] })`,
  ].join("\n")
}

/** Decide the entire inventory before writing the first example. */
const expectedSteps = ({ states, files }: Stepped): ReadonlyMap<string, ExpectedStep> | undefined => {
  const expected = new Map<string, ExpectedStep>()
  for (const { state, steps } of states) {
    const owner = state.slice(0, state.lastIndexOf("/"))
    const segment = state.slice(owner.length + 1)
    if (!isPluginId(owner) || !isSegment(segment)) return undefined
    for (const { name, file } of steps) {
      const path = stepPath(segment, name)
      if (path !== file || !name || name.includes("/") || name.includes(".") || isBadPackagePath(path)) return undefined
      if (expected.has(path) || !files.get(path)?.length) return undefined
      expected.set(path, { state, name, file: path })
    }
  }
  if ([...files.keys()].some((path) => path.startsWith("steps/") && !expected.has(path))) return undefined
  return expected
}

const runBuilt = async (request: Stepped, directory: string): Promise<StepsResult> => {
  const { states, files, limitMs, signal } = request
  const expected = expectedSteps(request)
  const invalid = { problems: [badReport("state.ts")] }
  if (!expected) return invalid
  await writeFile(join(directory, "package.json"), JSON.stringify({ type: "module" }), { flag: "wx" })
  await mkdir(join(directory, "steps"))
  for (const path of expected.keys()) {
    const bytes = files.get(path)
    if (!bytes) return invalid
    await writeFile(join(directory, path), bytes, { flag: "wx" })
  }
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "steps.mjs")
  await bundle(directory, stepsEntry(states, marker), script)
  let ended = ""
  const run = await execute(directory, script, { limitMs, signal, onTimeout: (written) => { ended = written } })
  // Progress may identify an unfinished step. It can never establish success.
  if (run === undefined) return unanswered(ended, marker, states)
  const final = `${marker}result:`
  if (run.exitCode !== 0) return run.stdout.includes(final) ? invalid : unanswered(run.stdout, marker, states)
  const report = readReport(run.stdout, final, "state.ts")
  if ("problems" in report || !isStepReport(report.reported, expected)) return invalid
  const { calls, findings } = report.reported
  return calls.length === 0 ? { findings } : { problems: [problem("effect-at-import", "state.ts",
    `a step called ${calls.join(", ")}`, "a step only turns the old value into the new one")] }
}

export async function runStepsInSandbox(stepped: Stepped): Promise<StepsResult> {
  const refusal = executionProblem(stepped)
  if (refusal) return { problems: [refusal] }
  try {
    return await inDirectory((directory) => runBuilt(stepped, directory))
  } catch (error) {
    if (error instanceof Error && "errors" in error) return { problems: [loadFailed("could not bundle step examples")] }
    return { problems: [processFailure(error, "state.ts")] }
  }
}
