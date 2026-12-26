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

const bundle = async (sandbox: Sandbox, marker: string, out: string): Promise<void> => {
  const { folder } = sandbox
  await build({
    stdin: { contents: await entryOf(sandbox, marker), resolveDir: folder, loader: "ts", sourcefile: "kit-probe.ts" },
    bundle: true, format: "esm", platform: "node", outfile: out, absWorkingDir: folder, logLevel: "silent",
    banner: { js: "import { createRequire } from \"node:module\"; const require = createRequire(import.meta.url);" },
    plugins: [loaders(folder)], inject: [sibling("guard")],
  })
}

const loadFailed = (message: string): Problem =>
  problem("load-failed", "plugin.ts", message, "make importing plugin.ts, contract.ts and state.ts work without doing anything")

const effectAtImport = (what: string): Problem => problem("effect-at-import", "plugin.ts",
  `importing the plugin ${what}`, "move network, timers and writing into the functions that run")

export type SandboxResult =
  | { readonly probed: Probed & { readonly ok: true } }
  | { readonly problems: readonly Problem[] }

const read = (stdout: string, marker: string): SandboxResult | undefined => {
  const at = stdout.lastIndexOf(marker)
  if (at < 0) return undefined
  const probed = JSON.parse(stdout.slice(at + marker.length)) as Probed
  const effects = probed.effects.length === 0 ? [] : [effectAtImport(`called ${[...new Set(probed.effects)].join(", ")}`)]
  if (!probed.ok) return { problems: [...probed.problems, ...effects] }
  return effects.length === 0 ? { probed } : { problems: effects }
}

const run = async (sandbox: Sandbox, directory: string): Promise<SandboxResult> => {
  const marker = `kit-${randomUUID()}:`
  const script = join(directory, "probe.mjs")
  await bundle(sandbox, marker, script)
  const args = ["--permission", `--allow-fs-read=${directory}`, `--allow-fs-read=${sandbox.folder}`, script]
  const result = await runNode({ args, cwd: directory, limitMs: sandbox.limitMs })
  if (result === undefined) {
    return { problems: [loadFailed(`importing the plugin did not end within ${sandbox.limitMs / 1000} seconds`)] }
  }
  const answer = read(result.stdout, marker)
  if (answer !== undefined) return answer
  if (result.stderr.includes("ERR_ACCESS_DENIED")) {
    return { problems: [effectAtImport("tried to reach what a plugin may not reach")] }
  }
  const reason = /^\w*Error.*$/mu.exec(result.stderr)?.at(0) ?? `the process ended with ${result.exitCode}`
  return { problems: [loadFailed(reason)] }
}

/** Imports `plugin.ts`, `contract.ts` and `state.ts` in a process of their own and describes the plugin there. */
export async function describeInSandbox(sandbox: Sandbox): Promise<SandboxResult> {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "kit-check-")))
  try {
    return await run(sandbox, directory)
  } catch (error) {
    if (error instanceof Error && "errors" in error) return { problems: [loadFailed(error.message)] }
    throw error
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
