import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join } from "node:path"
import { after } from "node:test"
import { fileURLToPath } from "node:url"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import { readManifest } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { createPlugin } from "../../../src/features/authoring/index.ts"
import type { Answer } from "../../../src/features/authoring/index.ts"
import { generateContract, packageClosure, packageContent } from "../../../src/features/packing/index.ts"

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

const roots: string[] = []
after(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))))

export const temporary = async (): Promise<string> => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "kit-contracts-")))
  roots.push(root)
  return root
}

export const core = fileURLToPath(new URL("packages/core/", repository))

const packedPackage = async (folder: string): Promise<string> => {
  const tarballs = await temporary()
  await pnpm(["pack", "--config.ignore-scripts=true", "--pack-destination", tarballs], folder)
  const [archive] = await readdir(tarballs)
  assert.ok(archive !== undefined)
  return `file:${join(tarballs, archive)}`
}

export const packedCore = (): Promise<string> => packedPackage(core)
export const packedHost = (): Promise<string> => packedPackage(fileURLToPath(new URL("packages/host/", repository)))
export const packedKit = (): Promise<string> => packedPackage(fileURLToPath(new URL("packages/kit/", repository)))

/** One installation of the packed core and the compiler, shared by the plugins of a test file. */
const install = async (): Promise<string> => {
  const root = await temporary()
  await writeFile(join(root, "package.json"), JSON.stringify({
    name: "author", private: true, type: "module",
    dependencies: {
      "@extension-foundation/core": await packedCore(), typebox: "1.4.12", typescript: "7.0.2",
      react: "19.3.1", "react-dom": "19.3.1", "@types/react": "19.3.4",
    },
  }))
  await pnpm(["install", "--prefer-offline", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], root)
  return join(root, "node_modules")
}

let installed: Promise<string> | undefined

/** `node_modules` of its own that links to each package of the shared installation: a test may add to it. */
const link = async (folder: string): Promise<void> => {
  installed ??= install()
  const shared = await installed
  const modules = join(folder, "node_modules")
  await mkdir(modules)
  for (const name of await readdir(shared)) {
    if (name.startsWith(".")) continue
    const scoped = name.startsWith("@")
    if (scoped) await mkdir(join(modules, name))
    const entries = scoped ? (await readdir(join(shared, name))).map((child) => join(name, child)) : [name]
    for (const entry of entries) await symlink(await realpath(join(shared, entry)), join(modules, entry), "junction")
  }
}

export interface Plugin { readonly folder: string; readonly write: (path: string, text: string) => Promise<void> }

export const writer = (folder: string): Plugin => ({
  folder,
  write: async (path, text) => {
    await mkdir(dirname(join(folder, path)), { recursive: true })
    await writeFile(join(folder, path), text)
  },
})

/** A created plugin with the packages it needs. */
export const plugin = async (): Promise<Plugin> => {
  const folder = join(await temporary(), "plugin")
  const created = await createPlugin({ folder, id: "acme/sample" })
  assert.ok(created.ok, JSON.stringify(created))
  await link(folder)
  return writer(folder)
}

export const codes = (answer: Answer): readonly string[] =>
  [...new Set([...answer.problems, ...answer.warnings].map(({ code }) => code))]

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

/** Install the chain's real synthetic owner and derive the legacy manifest's reference from it. */
export async function projectsWithOwner(folder: string, manifest: Manifest): Promise<Manifest> {
  const owner = join(folder, "node_modules/@test/chain-owner")
  await mkdir(owner, { recursive: true })
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/chain-owner", version: "1.0.0", type: "module",
    exports: { types: "./dist/index.d.ts", import: "./dist/index.js" },
    dependencies: { "@extension-foundation/core": "0.2.0", typebox: "1.4.12" } }))
  const source = await readFile(fileURLToPath(new URL("../../../../core/test/features/contract/chain/app.ts", import.meta.url)), "utf8")
  await writeFile(join(owner, "index.ts"), source.replace("../../../../src/features/contract/index.ts", "@extension-foundation/core"))
  execFileSync(process.execPath, [join(folder, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--module", "nodenext",
    "--moduleResolution", "nodenext", "--target", "es2024", "--declaration", "--outDir", "dist", "index.ts"], { cwd: owner })
  await unlink(join(owner, "index.ts"))
  const observed = execFileSync(process.execPath, ["--input-type=module", "-e",
    'import {issues} from "@test/chain-owner"; console.log(JSON.stringify({id:issues.create.id,kind:issues.create.kind}))'],
  { cwd: folder, encoding: "utf8" })
  assert.deepEqual(JSON.parse(observed), { id: "acme/issues.create", kind: "capability" })
  const digest = await packageContent(owner)
  const closure = await packageClosure(owner, "@test/chain-owner")
  const operations = manifest.opens.operations.map((operation) => ({ ...operation, contractReferences: { format: 1 as const,
    entries: operation.uses.map(({ id }) => {
      assert.equal(id, "acme/issues.create")
      return { id, kind: "capability" as const, package: "@test/chain-owner", version: "1.0.0", entry: "@test/chain-owner",
        path: ["issues", "create"], digest, closure }
    }) } }))
  return { ...manifest, opens: { ...manifest.opens, operations } }
}
