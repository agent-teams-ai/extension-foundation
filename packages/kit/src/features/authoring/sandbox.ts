import { randomUUID } from "node:crypto"
import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, extname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import type { BuildOptions, Plugin as BuildPlugin } from "esbuild"
import type { Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import type { PluginProject } from "./project.ts"
import { runNode } from "./process.ts"
import type { NodeRun } from "./process.ts"
import type { Probed, StepFinding, StepsOfState } from "./probe.ts"

export interface Sandbox { readonly folder: string; readonly project: PluginProject; readonly limitMs: number }

// The siblings are sources when the kit runs from its sources and compiled files when it is installed.
const sibling = (name: string): string => fileURLToPath(new URL(`./${name}${extname(import.meta.url)}`, import.meta.url))

const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false)

/** Every relative `import()` of the plugin becomes a module that only holds the path it asked for. */
const loaders = (folder: string): BuildPlugin => ({
  name: "kit-loaders",
  setup: (builder) => {
    builder.onResolve({ filter: /^\./ }, async ({ kind, importer, path }) => {
      if (kind !== "dynamic-import" || importer.includes("node_modules")) return undefined
      // The file that the path means, also without an extension.
      const found = await builder.resolve(path, { resolveDir: dirname(importer), kind: "import-statement" })
      const file = found.errors.length === 0 ? found.path : resolve(dirname(importer), path)
      return { path: relative(folder, file).replaceAll("\\", "/"), namespace: "kit-load" }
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
  const { version, title, builtWith, installed } = project
  const identity = { version, builtWith, title: title ?? "" }
  return [
    `import { report } from ${JSON.stringify(sibling("probe"))}`,
    ...modules.map((name) => `import * as ${name} from "./${name}.ts"`),
    `import plugin from "./plugin.ts"`,
    `await report({`,
    `  plugin, definitions: [${modules.map((name) => `...Object.entries(${name})`).join(", ")}],`,
    `  ...${JSON.stringify({ identity, installed, marker })},`,
    `})`,
  ].join("\n")
}

/** One script that runs without `node_modules` and records what it is not allowed to do. */
const bundle = async (folder: string, contents: string, out: string, options: BuildOptions = {}): Promise<void> => {
  await build({
    ...options,
    stdin: { contents, resolveDir: folder, loader: "ts", sourcefile: "kit-probe.ts" },
    bundle: true, format: "esm", platform: "node", outfile: out, absWorkingDir: folder, logLevel: "silent",
    banner: { js: "import { createRequire } from \"node:module\"; const require = createRequire(import.meta.url);" },
    inject: [sibling("guard")],
  })
}

/** The script may read its own directory and what is named, and nothing else. */
const execute = (
  directory: string, script: string, { limitMs, readable = [], onTimeout }: Pick<NodeRun, "limitMs" | "onTimeout"> & { readonly readable?: readonly string[] },
) => runNode({
  args: ["--permission", ...[directory, ...readable].map((path) => `--allow-fs-read=${path}`), script],
  cwd: directory, limitMs, ...(onTimeout === undefined ? {} : { onTimeout }),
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
export interface ProbeRun extends Imported {
  readonly folder: string
  readonly limitMs: number
  /** `effects` is the module whose `effects` lists what the imported code tried to do. */
  readonly entry: (marker: string, effects: string) => string | Promise<string>
}

export type ProbeResult = { readonly reported: unknown } | { readonly problems: readonly Problem[] }

/** The imported code can print too, so the report may be anything. */
const reportedIn = (probe: ProbeRun, text: string): ProbeResult => {
  try {
    return { reported: JSON.parse(text) as unknown }
  } catch {
    return { problems: [loadFailed(`importing ${probe.subject} did not give a readable report`, probe)] }
  }
}

const run = async (probe: ProbeRun, directory: string): Promise<ProbeResult> => {
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "probe.mjs")
  const contents = await probe.entry(marker, sibling("guard"))
  await bundle(probe.folder, contents, script, { plugins: [loaders(probe.folder)] })
  const result = await execute(directory, script, { limitMs: probe.limitMs, readable: [probe.folder] })
  if (result === undefined) {
    return { problems: [loadFailed(`importing ${probe.subject} did not end within ${probe.limitMs / 1000} seconds`, probe)] }
  }
  const at = result.stdout.lastIndexOf(marker)
  if (at >= 0) return reportedIn(probe, result.stdout.slice(at + marker.length))
  if (result.stderr.includes("ERR_ACCESS_DENIED")) {
    return { problems: [effectAtImport("tried to reach what a plugin may not reach", probe)] }
  }
  const reason = /^\w*Error.*$/mu.exec(result.stderr)?.at(0) ?? `the process ended with ${result.exitCode}`
  return { problems: [loadFailed(reason, probe)] }
}

/** Bundles the entry and runs it in a process of its own that may only read. */
export async function runProbe(probe: ProbeRun): Promise<ProbeResult> {
  try {
    return await inDirectory((directory) => run(probe, directory))
  } catch (error) {
    if (error instanceof Error && "errors" in error) return { problems: [loadFailed(error.message, probe)] }
    throw error
  }
}

/** Imports `plugin.ts`, `contract.ts` and `state.ts` in a process of their own and describes the plugin there. */
export async function describeInSandbox(sandbox: Sandbox): Promise<SandboxResult> {
  const { folder, limitMs } = sandbox
  const result = await runProbe({ ...plugin, folder, limitMs, entry: (marker) => entryOf(sandbox, marker) })
  if ("problems" in result) return result
  const probed = result.reported as Probed
  const effects = probed.effects.length === 0 ? [] : [effectAtImport(`called ${[...new Set(probed.effects)].join(", ")}`)]
  if (!probed.ok) return { problems: [...probed.problems, ...effects] }
  return effects.length === 0 ? { probed } : { problems: effects }
}

export type StepsResult =
  | { readonly findings: readonly StepFinding[] }
  | { readonly problems: readonly Problem[] }

export interface Stepped {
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

const runBuilt = async ({ states, files, limitMs }: Stepped, directory: string): Promise<StepsResult> => {
  await writeFile(join(directory, "package.json"), JSON.stringify({ type: "module" }))
  for (const { file } of states.flatMap(({ steps }) => steps)) {
    await mkdir(dirname(join(directory, file)), { recursive: true })
    await writeFile(join(directory, file), files.get(file) ?? "")
  }
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "steps.mjs")
  // The steps are bundled into the program, so that the guard stands in their files too.
  await bundle(directory, stepsEntry(states, marker), script)
  let ended = ""
  const run = await execute(directory, script, { limitMs, onTimeout: (written) => { ended = written } })
  const stdout = run?.stdout ?? ended
  const answered = stdout.lastIndexOf(`\n${marker}{`)
  if (answered < 0) return unanswered(stdout, marker, states)
  const { findings, calls } = JSON.parse(stdout.slice(answered + marker.length + 1)) as
    { readonly findings: readonly StepFinding[]; readonly calls: readonly string[] }
  return calls.length === 0 ? { findings } : { problems: [problem("effect-at-import", "state.ts",
    `a step called ${calls.join(", ")}`, "a step only turns the old value into the new one")] }
}

/** Runs the examples of the built steps in a process of their own. */
export const runStepsInSandbox = (stepped: Stepped): Promise<StepsResult> =>
  inDirectory((directory) => runBuilt(stepped, directory))
