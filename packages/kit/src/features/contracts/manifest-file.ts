import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { hasCode, regularBytes } from "../packing/index.ts"

const isSection = (value: unknown): value is object => typeof value === "object" && value !== null && !Array.isArray(value)

/** The fields of an object in the order of the file. */
const fieldsIn = (value: unknown): Map<string, unknown> => new Map(isSection(value) ? Object.entries(value) : [])

export interface Declared { readonly from: string | undefined }

export class ManifestConflict extends Error {
  readonly path: string
  constructor(path: string) {
    super("package.json has a competing writer; retry after it finishes or resolve an abandoned Kit lock")
    this.path = path
  }
}

/**
 * Writes one dependency into `package.json` of the folder. The order of the fields, the indent and the line
 * endings of the file stay; a file that already says this is not written.
 */
export async function declareDependency(folder: string, name: string, version: string): Promise<Declared> {
  const lock = join(folder, ".kit-manifest-lock")
  try { await mkdir(lock) } catch (error) {
    if (hasCode(error, "EEXIST")) throw new ManifestConflict(join(folder, "package.json"))
    throw error
  }
  try { return await updateDependency(folder, name, version) }
  finally { await rm(lock, { recursive: true }) }
}

const updateDependency = async (folder: string, name: string, version: string): Promise<Declared> => {
  const path = join(folder, "package.json")
  const original = await regularBytes(path, 1024 * 1024)
  const mode = (await stat(path)).mode & 0o777
  const text = original.toString("utf8")
  const parsed: unknown = JSON.parse(text)
  if (!isSection(parsed)) throw new Error(`${path} is not an object`)
  const data = fieldsIn(parsed)
  const field = fieldsIn(data.get("dependencies")).has(name) ? "dependencies" : "devDependencies"
  const section = fieldsIn(data.get(field))
  const known = section.get(name)
  const from = typeof known === "string" ? known : undefined
  if (from === version) return { from }
  data.set(field, Object.fromEntries(section.set(name, version)))
  const indent = /^[ \t]+/mu.exec(text)?.at(0) ?? "  "
  const written = `${JSON.stringify(Object.fromEntries(data), null, indent)}${text.endsWith("\n") ? "\n" : ""}`
  const temporary = await mkdtemp(join(folder, ".kit-manifest-"))
  try {
    const staged = join(temporary, "package.json")
    await writeFile(staged, text.includes("\r\n") ? written.replaceAll("\n", "\r\n") : written, { flag: "wx", mode })
    // Cooperating Kit writers hold the lock across read and replacement. External editors do not.
    if (!(await regularBytes(path, 1024 * 1024)).equals(original)) throw new ManifestConflict(path)
    await rename(staged, path)
  } finally {
    await rm(temporary, { recursive: true })
  }
  return { from }
}

const locks: readonly (readonly [file: string, command: string])[] = [
  ["pnpm-lock.yaml", "pnpm install"], ["yarn.lock", "yarn install"], ["bun.lock", "bun install"],
  ["bun.lockb", "bun install"], ["package-lock.json", "npm install"],
]

/** The command of the nearest lockfile upwards. */
export async function installCommand(folder: string): Promise<string> {
  for (let at = folder; ; at = dirname(at)) {
    for (const [file, command] of locks) {
      if (await stat(join(at, file)).then(() => true, () => false)) return command
    }
    if (dirname(at) === at) return "npm install"
  }
}
