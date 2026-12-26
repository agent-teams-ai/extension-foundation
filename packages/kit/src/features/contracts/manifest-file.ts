import { readFile, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

type Section = Record<string, unknown>

const isSection = (value: unknown): value is Section => typeof value === "object" && value !== null && !Array.isArray(value)

export interface Declared { readonly from: string | undefined }

/**
 * Writes one dependency into `package.json` of the folder. The order of the fields, the indent and the line
 * endings of the file stay; a file that already says this is not written.
 */
export async function declareDependency(folder: string, name: string, version: string): Promise<Declared> {
  const path = join(folder, "package.json")
  const text = await readFile(path, "utf8")
  const data: unknown = JSON.parse(text)
  if (!isSection(data)) throw new Error(`${path} is not an object`)
  const field = isSection(data["dependencies"]) && name in data["dependencies"] ? "dependencies" : "devDependencies"
  const section = isSection(data[field]) ? data[field] : {}
  const from = typeof section[name] === "string" ? section[name] : undefined
  if (from === version) return { from }
  data[field] = { ...section, [name]: version }
  const indent = /^[ \t]+/mu.exec(text)?.[0] ?? "  "
  const written = `${JSON.stringify(data, null, indent)}${text.endsWith("\n") ? "\n" : ""}`
  const temporary = `${path}.kit`
  try {
    await writeFile(temporary, text.includes("\r\n") ? written.replaceAll("\n", "\r\n") : written)
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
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
