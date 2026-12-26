import { randomUUID } from "node:crypto"
import { mkdtemp, realpath, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, extname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import type { Plugin as BuildPlugin } from "esbuild"
import type { Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import type { PluginProject } from "./project.ts"
import { runNode } from "./process.ts"
import type { Probed } from "./probe.ts"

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

/** A script that imports code of the folder and reports, as JSON after the marker, what it found. */
export interface ProbeRun extends Imported {
  readonly folder: string
  readonly limitMs: number
  /** `effects` is the module whose `effects` lists what the imported code tried to do. */
  readonly entry: (marker: string, effects: string) => string | Promise<string>
}

const bundle = async ({ folder, entry }: ProbeRun, marker: string, out: string): Promise<void> => {
  await build({
    stdin: { contents: await entry(marker, sibling("guard")), resolveDir: folder, loader: "ts", sourcefile: "kit-probe.ts" },
    bundle: true, format: "esm", platform: "node", outfile: out, absWorkingDir: folder, logLevel: "silent",
    banner: { js: "import { createRequire } from \"node:module\"; const require = createRequire(import.meta.url);" },
    plugins: [loaders(folder)], inject: [sibling("guard")],
  })
}

/** What is imported, as the problems of the import name it. */
export interface Imported { readonly at: string; readonly subject: string; readonly files: string }

const plugin: Imported = { at: "plugin.ts", subject: "the plugin", files: "plugin.ts, contract.ts and state.ts" }

const loadFailed = ({ at, files }: Imported, message: string): Problem =>
  problem("load-failed", at, message, `make importing ${files} work without doing anything`)

const effectAtImport = ({ at, subject }: Imported, what: string): Problem => problem("effect-at-import", at,
  `importing ${subject} ${what}`, "move network, timers and writing into the functions that run")

export type SandboxResult =
  | { readonly probed: Probed & { readonly ok: true } }
  | { readonly problems: readonly Problem[] }

export type ProbeResult = { readonly reported: unknown } | { readonly problems: readonly Problem[] }

/** The imported code can print too, so the report may be anything. */
const reportedIn = (probe: ProbeRun, text: string): ProbeResult => {
  try {
    return { reported: JSON.parse(text) as unknown }
  } catch {
    return { problems: [loadFailed(probe, `importing ${probe.subject} did not give a readable report`)] }
  }
}

const run = async (probe: ProbeRun, directory: string): Promise<ProbeResult> => {
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "probe.mjs")
  await bundle(probe, marker, script)
  const args = ["--permission", `--allow-fs-read=${directory}`, `--allow-fs-read=${probe.folder}`, script]
  const result = await runNode({ args, cwd: directory, limitMs: probe.limitMs })
  if (result === undefined) {
    return { problems: [loadFailed(probe, `importing ${probe.subject} did not end within ${probe.limitMs / 1000} seconds`)] }
  }
  const at = result.stdout.lastIndexOf(marker)
  if (at >= 0) return reportedIn(probe, result.stdout.slice(at + marker.length))
  if (result.stderr.includes("ERR_ACCESS_DENIED")) {
    return { problems: [effectAtImport(probe, "tried to reach what a plugin may not reach")] }
  }
  const reason = /^\w*Error.*$/mu.exec(result.stderr)?.at(0) ?? `the process ended with ${result.exitCode}`
  return { problems: [loadFailed(probe, reason)] }
}

/** Bundles the entry and runs it in a process of its own that may only read. */
export async function runProbe(probe: ProbeRun): Promise<ProbeResult> {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "kit-check-")))
  try {
    return await run(probe, directory)
  } catch (error) {
    if (error instanceof Error && "errors" in error) return { problems: [loadFailed(probe, error.message)] }
    throw error
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** Imports `plugin.ts`, `contract.ts` and `state.ts` in a process of their own and describes the plugin there. */
export async function describeInSandbox(sandbox: Sandbox): Promise<SandboxResult> {
  const { folder, limitMs } = sandbox
  const result = await runProbe({ ...plugin, folder, limitMs, entry: (marker) => entryOf(sandbox, marker) })
  if ("problems" in result) return result
  const probed = result.reported as Probed
  const effects = probed.effects.length === 0
    ? [] : [effectAtImport(plugin, `called ${[...new Set(probed.effects)].join(", ")}`)]
  if (!probed.ok) return { problems: [...probed.problems, ...effects] }
  return effects.length === 0 ? { probed } : { problems: effects }
}
