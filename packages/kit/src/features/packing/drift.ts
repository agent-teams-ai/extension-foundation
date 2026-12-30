import { realpath } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { manifestText, pluginPackageName, readManifest } from "@extension-foundation/core"
import type { Manifest, ManifestContractReference, Problem } from "@extension-foundation/core"
import { packContract } from "./archive.ts"
import { artifactDirectory, hasCode, regularBytes, regularPath } from "./file-output.ts"
import { installedPackage, packageClosure, packageContent, verifyProjectOwner } from "./owner-files.ts"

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

const closureKey = (entries: readonly { readonly path: readonly string[]; readonly version?: string; readonly digest?: string; readonly absent?: true }[]): string =>
  JSON.stringify(entries.map(({ path, version, digest, absent }) => [path, version ?? null, digest ?? null, absent === true]))

const entries = (value: unknown): readonly (readonly [string, unknown])[] =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? Object.entries(value) : []

/** Verify owner bytes by file reads only. No package or application code runs during drift checks. */
const ownerProblems = async (folder: string, sdk: string, manifest: Manifest): Promise<readonly Problem[]> => {
  const refs = manifest.opens.operations.flatMap((operation) => operation.contractReferences?.entries ?? [])
    .filter((reference): reference is ManifestContractReference => !("local" in reference))
  if (refs.length === 0) return []
  const installed = await installedPackage(folder, sdk)
  if (installed === undefined) return [issue("contract-owner-missing", sdk, `install ${sdk} and its declared owner packages`, sdk)]
  const from = await realpath(installed.folder)
  const owners = new Map<string, { readonly version: string; readonly digest: string; readonly closure: string }>()
  for (const ref of refs) {
    const previous = owners.get(ref.package)
    if (previous !== undefined && (previous.version !== ref.version || previous.digest !== ref.digest || previous.closure !== closureKey(ref.closure))) {
      return [issue("contract-owner-conflict", sdk, `the recorded owner ${ref.package} has conflicting identities`, sdk)]
    }
    owners.set(ref.package, { version: ref.version, digest: ref.digest, closure: closureKey(ref.closure) })
  }
  const problems: Problem[] = []
  for (const [name, expected] of owners) {
    try {
      await verifyProjectOwner(folder, name, expected.version, expected.digest)
    } catch {
      problems.push(issue("contract-owner-drift", name, `the project declaration for ${name} differs from its recorded identity`, sdk))
      continue
    }
    const direct = await installedPackage(folder, name)
    if (direct === undefined || direct.data.name !== name || direct.data.version !== expected.version) {
      problems.push(issue("contract-owner-missing", name, `the declared owner package ${name} is not installed at its recorded version`, sdk))
      continue
    }
    const owner = await installedPackage(from, name)
    if (owner === undefined) {
      problems.push(issue("contract-owner-missing", name, `the owner package ${name} is not installed`, sdk))
      continue
    }
    try {
      if (await packageContent(direct.folder) !== expected.digest || closureKey(await packageClosure(direct.folder, name)) !== expected.closure ||
        owner.data.name !== name || owner.data.version !== expected.version || await packageContent(owner.folder) !== expected.digest ||
        closureKey(await packageClosure(owner.folder, name)) !== expected.closure) {
        problems.push(issue("contract-owner-drift", name, `the installed owner ${name} differs from its recorded identity`, sdk))
      }
    } catch {
      problems.push(issue("contract-owner-unreadable", name, `the installed owner ${name} cannot be identified`, sdk))
    }
  }
  return problems
}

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
    if (bytes.equals(await packContract(manifest))) return await ownerProblems(folder, name, manifest)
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
