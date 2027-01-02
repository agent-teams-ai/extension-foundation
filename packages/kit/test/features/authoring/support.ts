import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join } from "node:path"
import { after } from "node:test"
import { fileURLToPath } from "node:url"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import type { Manifest } from "@extension-foundation/core"
import { packageClosure, packageContent } from "../../../src/features/packing/index.ts"
import { createPlugin } from "../../../src/features/authoring/index.ts"
import type { Answer } from "../../../src/features/authoring/index.ts"

const core = fileURLToPath(new URL("../../../../core/", import.meta.url))
const executor = createProcessExecutor(createNodeProcessAdapter())
const environment = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))

const run = async (args: readonly string[], cwd: string): Promise<string> => {
  const result = await executor.run({
    command: process.execPath, args: [...args], cwd, environment,
    timeoutMs: 180_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024,
  })
  assert.equal(result.exitCode, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`)
  return result.stdout
}

const pnpm = async (args: readonly string[], cwd: string): Promise<void> => {
  const executable = process.env["npm_execpath"]
  assert.ok(executable !== undefined && isAbsolute(executable), "run this test through the repository's pnpm")
  await run([executable, ...args], cwd)
}

const roots: string[] = []
// At the end of the file, not of the test that asked first: the installation is shared.
after(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))))

export const temporary = async (): Promise<string> => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "kit-authoring-")))
  roots.push(root)
  return root
}

/** One installation of the packed core, the compiler and typebox, shared by the plugins of a test file. */
const install = async (): Promise<string> => {
  const root = await temporary()
  const tarballs = join(root, "tarballs")
  await pnpm(["pack", "--config.ignore-scripts=true", "--pack-destination", tarballs], core)
  const [archive] = await readdir(tarballs)
  assert.ok(archive !== undefined)
  await writeFile(join(root, "package.json"), JSON.stringify({
    name: "author", private: true, type: "module",
    dependencies: {
      "@extension-foundation/core": `file:${join(tarballs, archive)}`, typebox: "1.4.12", typescript: "7.0.2",
      react: "19.3.1", "react-dom": "19.3.1", "@types/react": "19.3.4",
    },
  }))
  await pnpm(["install", "--prefer-offline", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], root)
  return join(root, "node_modules")
}

let installed: Promise<string> | undefined

const opener = fileURLToPath(new URL("../../../../host/test/composition/open-archive.ts", import.meta.url))

export interface Opened {
  readonly digest: string
  readonly manifest: { readonly contributes: readonly { readonly id: string }[] }
  readonly files: readonly string[]
}

/** What the Host reads from a package file. It runs in its own process: the kit does not depend on the Host. */
export const openArchive = async (file: string): Promise<Opened> => {
  const result = await executor.run({
    command: process.execPath, args: [opener, file], cwd: dirname(opener), environment,
    timeoutMs: 60_000, strictUtf8: true,
  })
  assert.equal(result.exitCode, 0, result.stderr)
  return JSON.parse(result.stdout) as Opened
}

export const link = async (folder: string): Promise<void> => {
  installed ??= install()
  await symlink(await installed, join(folder, "node_modules"), "junction")
}

export interface Plugin { readonly trustProject: true; readonly folder: string; readonly write: (path: string, text: string) => Promise<void> }

export const writer = (folder: string): Plugin => ({
  folder, trustProject: true,
  write: async (path, text) => {
    await mkdir(dirname(join(folder, path)), { recursive: true })
    await writeFile(join(folder, path), text)
  },
})

export const plugin = async (
  options: { readonly universal?: boolean; readonly name?: string; readonly place?: string } = {},
): Promise<Plugin> => {
  const folder = join(await temporary(), options.name ?? "plugin")
  const created = await createPlugin({ folder, id: "acme/sample", universal: options.universal, place: options.place })
  assert.ok(created.ok, JSON.stringify(created))
  await link(folder)
  return writer(folder)
}

export const codes = (answer: Answer): readonly string[] =>
  [...new Set([...answer.problems, ...answer.warnings].map(({ code }) => code))]

export const read = (folder: string, path: string): Promise<string> => readFile(join(folder, path), "utf8")

/** Install the chain's real synthetic owner and derive the legacy manifest's reference from it. */
export async function projectsWithOwner(folder: string, manifest: Manifest): Promise<Manifest> {
  const owner = join(folder, "node_modules/@test/chain-owner")
  await mkdir(owner, { recursive: true })
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/chain-owner", version: "1.0.0", type: "module",
    exports: { types: "./dist/index.d.ts", import: "./dist/index.js" },
    dependencies: { "@extension-foundation/core": "0.3.0", typebox: "1.4.12" } }))
  const source = await readFile(fileURLToPath(new URL("../../../../core/test/features/contract/chain/app.ts", import.meta.url)), "utf8")
  await writeFile(join(owner, "index.ts"), source.replace("../../../../src/features/contract/index.ts", "@extension-foundation/core"))
  await run([join(folder, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--module", "nodenext",
    "--moduleResolution", "nodenext", "--target", "es2024", "--declaration", "--outDir", "dist", "index.ts"], owner)
  await unlink(join(owner, "index.ts"))
  const observed = await run(["--input-type=module", "-e",
    'import {issues} from "@test/chain-owner"; console.log(JSON.stringify({id:issues.create.id,kind:issues.create.kind}))'], folder)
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
