import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"

/** The fields that the kit reads from `package.json` and `contract.json`. */
export interface PackageData {
  readonly version?: unknown
  readonly displayName?: unknown
  readonly plugin?: unknown
  readonly dependencies?: unknown
  readonly devDependencies?: unknown
  readonly peerDependencies?: unknown
}

export interface InstalledPackage { readonly folder: string; readonly data: PackageData }

const isMissing = (error: unknown): boolean => error instanceof Error && "code" in error && error.code === "ENOENT"

export const readJson = async (path: string): Promise<PackageData | undefined> => {
  try {
    const data: unknown = JSON.parse(await readFile(path, "utf8"))
    return typeof data === "object" && data !== null ? data : undefined
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
}

/** The package of this name as the plugin resolves it: the nearest `node_modules` upwards. */
export async function installedPackage(from: string, name: string): Promise<InstalledPackage | undefined> {
  for (let at = from; ; at = dirname(at)) {
    const folder = join(at, "node_modules", name)
    const data = await readJson(join(folder, "package.json"))
    if (data !== undefined) return { folder, data }
    if (dirname(at) === at) return undefined
  }
}

export interface PluginProject {
  readonly version: string
  readonly title: string | undefined
  readonly builtWith: string
  /** Contract packages of other plugins, from their `contract.json`. */
  readonly installed: readonly { readonly plugin: string; readonly version: string }[]
  /** The folders of those packages. */
  readonly contracts: readonly string[]
}

const text = (value: unknown): string | undefined => typeof value === "string" ? value : undefined

type Contract = PluginProject["installed"][number] & { readonly folder: string }

const contractsOf = async (folder: string, names: readonly string[]): Promise<readonly Contract[]> => {
  const found = await Promise.all(names.filter((name) => name.endsWith("-contract")).map(async (name) => {
    const installed = await installedPackage(folder, name)
    const contract = installed === undefined ? undefined : await readJson(join(installed.folder, "contract.json"))
    const plugin = text(contract?.plugin)
    const version = text(contract?.version)
    return installed === undefined || plugin === undefined || version === undefined
      ? [] : [{ plugin, version, folder: installed.folder }]
  }))
  return found.flat()
}

export async function readProject(folder: string): Promise<PluginProject> {
  const data = await readJson(join(folder, "package.json"))
  const version = text(data?.version)
  if (data === undefined || version === undefined) {
    throw new Error(`no package.json with a version in ${folder}`)
  }
  const dependencies = [data.dependencies, data.devDependencies]
    .flatMap((entry) => typeof entry === "object" && entry !== null ? Object.keys(entry) : [])
  const core = await installedPackage(folder, "@extension-foundation/core")
  const contracts = await contractsOf(folder, dependencies)
  return {
    version,
    title: text(data.displayName) || undefined,
    builtWith: text(core?.data.version) ?? "0.0.0",
    installed: contracts.map(({ plugin, version }) => ({ plugin, version })),
    contracts: contracts.map((contract) => contract.folder),
  }
}
