import assert from "node:assert/strict"
import { mkdir, readdir, readFile, realpath, rm, symlink, unlink, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, join } from "node:path"
import { fileURLToPath } from "node:url"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import { readManifest } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { generateContract } from "../../../src/features/packing/index.ts"

const repository = new URL("../../../../../", import.meta.url)
const executor = createProcessExecutor(createNodeProcessAdapter())

export const run = async (args: readonly string[], cwd: string): Promise<string> => {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
  const result = await executor.run({
    command: process.execPath, args: [...args], cwd, environment,
    timeoutMs: 180_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024,
  })
  assert.equal(result.exitCode, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`)
  return result.stdout
}

export const pnpm = async (args: readonly string[], cwd: string): Promise<void> => {
  const executable = process.env["npm_execpath"]
  assert.ok(executable !== undefined && isAbsolute(executable), "run this test through the repository's pnpm")
  await run([executable, ...args], cwd)
}

/** The shared installation of the plugin is replaced by a folder of its own that links to each of its packages. */
export const ownModules = async (folder: string): Promise<void> => {
  const modules = join(folder, "node_modules")
  const shared = await realpath(modules)
  await unlink(modules).catch(() => rm(modules, { recursive: true }))
  await mkdir(modules)
  for (const name of await readdir(shared)) {
    if (name.startsWith(".")) continue
    const scoped = name.startsWith("@")
    if (scoped) await mkdir(join(modules, name))
    const entries = scoped ? (await readdir(join(shared, name))).map((child) => join(name, child)) : [name]
    for (const entry of entries) await symlink(await realpath(join(shared, entry)), join(modules, entry), "junction")
  }
}

interface Declared { devDependencies?: Record<string, string>; dependencies?: Record<string, string> }

export const declare = async (folder: string, name: string, version: string): Promise<void> => {
  const path = join(folder, "package.json")
  const data = JSON.parse(await readFile(path, "utf8")) as Declared
  data.devDependencies = { ...data.devDependencies, [name]: version }
  await writeFile(path, JSON.stringify(data, null, 2))
}

/** Puts a package into the `node_modules` of the folder and lists it as a dev dependency. */
export const addPackage = async (folder: string, name: string, files: Iterable<readonly [string, string | Uint8Array]>): Promise<string> => {
  const target = join(folder, "node_modules", name)
  for (const [path, content] of files) {
    await mkdir(dirname(join(target, path)), { recursive: true })
    await writeFile(join(target, path), content)
  }
  await declare(folder, name, "1.0.0")
  return target
}

const packageJson = (name: string): string => JSON.stringify({
  name, version: "1.0.0", type: "module", exports: { ".": { types: "./index.d.ts", default: "./index.js" } },
  dependencies: { "@extension-foundation/core": "*" },
})

/** A contract package of an application, written in TypeScript and built as such a package is. */
export const addSourcePackage = async (folder: string, name: string, source: string): Promise<void> => {
  const target = await addPackage(folder, name, [["package.json", packageJson(name)], ["index.ts", source]])
  await writeFile(join(target, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024", "DOM"], types: [],
      strict: true, exactOptionalPropertyTypes: true, declaration: true,
    },
    include: ["index.ts"],
  }))
  const compiler = join(await realpath(join(folder, "node_modules", "typescript")), "bin", "tsc")
  await run([compiler, "--project", "tsconfig.json", "--pretty", "false"], target)
  await unlink(join(target, "index.ts"))
}

export const notesSource = (): Promise<string> =>
  readFile(fileURLToPath(new URL("fixtures/notes-contract/src/index.ts", repository)), "utf8")

export const fixtureManifest = async (name: "projects" | "history"): Promise<Manifest> => {
  const file = new URL(`packages/core/test/features/manifest/${name}.manifest.json`, repository)
  const reading = readManifest(await readFile(file))
  assert.ok(reading.ok, JSON.stringify(reading))
  return reading.manifest
}

export const addContract = async (folder: string, manifest: Manifest): Promise<void> => {
  await addPackage(folder, `@${manifest.id}-contract`, generateContract(manifest))
}
