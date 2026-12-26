import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join } from "node:path"
import { after } from "node:test"
import { fileURLToPath } from "node:url"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import { createPlugin } from "../../../src/features/authoring/index.ts"
import type { Answer } from "../../../src/features/authoring/index.ts"

const core = fileURLToPath(new URL("../../../../core/", import.meta.url))
const executor = createProcessExecutor(createNodeProcessAdapter())
const environment = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))

const pnpm = async (args: readonly string[], cwd: string): Promise<void> => {
  const executable = process.env["npm_execpath"]
  assert.ok(executable !== undefined && isAbsolute(executable), "run this test through the repository's pnpm")
  const result = await executor.run({
    command: process.execPath, args: [executable, ...args], cwd, environment,
    timeoutMs: 180_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024,
  })
  assert.equal(result.exitCode, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`)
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
