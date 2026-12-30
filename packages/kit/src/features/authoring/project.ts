import { join } from "node:path"
import { installedPackage, readJson } from "../packing/index.ts"
import type { PackageData, InstalledPackage } from "../packing/index.ts"
export { installedPackage, readJson }
export type { PackageData, InstalledPackage }

import type { OwnerInput } from "./owner-inputs.ts"

export interface PluginProject {
  readonly version: string
  readonly owners?: readonly OwnerInput[]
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
