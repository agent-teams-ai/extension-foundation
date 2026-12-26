import { dirname, join, resolve } from "node:path"
import { manifestText, pluginPackageName, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { packContract } from "./archive.ts"
import { artifactDirectory, hasCode, regularBytes, regularPath } from "./file-output.ts"

export const maximumContractInput = 1024 * 1024

/** Keep only manifest data needed to reproduce a contract. This records consistency, not provenance. */
export const contractInput = (manifest: Manifest): Uint8Array => new TextEncoder().encode(manifestText({
  ...manifest, contributes: [], files: [], settings: [], environment: [],
  state: manifest.state.filter((state) => state.allow.includes("read")).map(({ steps: _steps, ...state }) => state),
}))

const issue = (code: string, at: string, message: string, name: string): Problem => ({
  code, at, message,
  fix: `verify the archive for ${name}, then explicitly regenerate with extension-kit use <plugin-archive.tgz>; check never replaces it`,
})

const entries = (value: unknown): readonly (readonly [string, unknown])[] =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? Object.entries(value) : []

const inspect = async (folder: string, name: string, specifier: string): Promise<readonly Problem[]> => {
  const archive = resolve(folder, specifier.slice("file:".length))
  const source = join(dirname(archive), "source.json")
  let input: Uint8Array
  try {
    await regularPath(folder, source)
    input = await regularBytes(source, maximumContractInput)
  } catch (error) {
    return [issue(hasCode(error, "ENOENT") ? "contract-input-missing" : "contract-input-unreadable", source,
      `cannot read the recorded input for ${name}`, name)]
  }
  const read = readManifest(input)
  if (!read.ok) return [issue("contract-input-unreadable", source, `the recorded manifest for ${name} is invalid`, name)]
  const manifest = read.manifest
  const expected = `file:contracts/${artifactDirectory(manifest.id, manifest.version)}/contract.tgz`
  if (name !== `${pluginPackageName(manifest.id)}-contract` || specifier !== expected) {
    return [issue("contract-identity", source, `the recorded identity ${manifest.id}@${manifest.version} does not match ${name} at ${specifier}`, name)]
  }
  let bytes: Buffer
  try { bytes = await regularBytes(archive, 20 * 1024 * 1024) } catch (error) {
    return [issue(hasCode(error, "ENOENT") ? "contract-missing" : "contract-unreadable", archive,
      `cannot read the local contract ${manifest.id}@${manifest.version}`, name)]
  }
  try {
    if (bytes.equals(await packContract(manifest))) return []
  } catch {
    return [issue("contract-input-unreadable", source, `the recorded input cannot generate ${name}`, name)]
  }
  return [issue("contract-outdated", archive,
    `local bytes differ from the recorded contract ${manifest.id}@${manifest.version}; imports from ${name} may be outdated`, name)]
}

/** Compare managed local dependencies in memory. No project import, dependency edit or regeneration on disk. */
export async function localContractProblems(folder: string): Promise<readonly Problem[]> {
  const root = resolve(folder)
  const data: unknown = JSON.parse((await regularBytes(join(root, "package.json"), maximumContractInput)).toString("utf8"))
  const fields = new Map(entries(data))
  const dependencies = new Map([...entries(fields.get("devDependencies")), ...entries(fields.get("dependencies"))])
  const problems: Problem[] = []
  for (const [name, specifier] of dependencies) {
    if (name.endsWith("-contract") && typeof specifier === "string" && specifier.startsWith("file:contracts/")) {
      problems.push(...await inspect(root, name, specifier))
    }
  }
  return problems
}
