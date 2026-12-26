import { mkdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { isPluginId, isVersion, pluginPackageName } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { answerOf, opensSomething, problem, readJson } from "../authoring/index.ts"
import { packContract } from "../packing/index.ts"
import { readArchive } from "./archive.ts"
import { declareDependency, installCommand } from "./manifest-file.ts"
import { latestVersion } from "./registry.ts"
import type { UseAnswer } from "./types.ts"

export interface UseRequest {
  readonly folder: string
  /** `<owner>/<name>[@<version>]`, or the path of the archive of a plugin. */
  readonly target: string
}

interface Chosen {
  readonly name: string
  readonly version: string
  /** The contract package to write first, for an archive. */
  readonly contract?: { readonly path: string; readonly bytes: Uint8Array }
}

type Choice = Chosen | { readonly problems: readonly Problem[] }

const refused = (code: string, at: string, message: string, fix: string): Choice =>
  ({ problems: [problem(code, at, message, fix)] })

const contractName = (id: string): string => `${pluginPackageName(id)}-contract`

const fromRegistry = async (folder: string, target: string): Promise<Choice> => {
  const [id = "", version, ...rest] = target.split("@")
  if (!isPluginId(id) || rest.length > 0 || (version !== undefined && !isVersion(version))) {
    return refused("bad-shape", target, "is not a plugin and not an archive",
      "give <owner>/<name>, <owner>/<name>@<version> or a .tgz file")
  }
  const name = contractName(id)
  if (version !== undefined) return { name, version }
  const latest = await latestVersion(folder, name)
  return "problems" in latest ? latest : { name, version: latest.version }
}

const contractBytes = async (file: string, manifest: Manifest): Promise<Uint8Array | { readonly problems: readonly Problem[] }> => {
  try {
    return await packContract(manifest)
  } catch (error) {
    return { problems: [problem("bad-archive", file, error instanceof Error ? error.message : String(error),
      "pack the plugin again with extension-kit pack")] }
  }
}

const fromArchive = async (folder: string, file: string): Promise<Choice> => {
  const reading = await readArchive(resolve(file))
  if ("problems" in reading) return reading
  const { manifest } = reading
  // The version names the file that is written.
  if (!isVersion(manifest.version)) {
    return refused("bad-archive", file, "its version is not an exact version", "pack the plugin again with extension-kit pack")
  }
  if (!opensSomething(manifest)) {
    return refused("nothing-opened", file, `${manifest.id} opens nothing that another plugin could use`,
      "ask its author to open a place, an operation, an event or a state")
  }
  const bytes = await contractBytes(file, manifest)
  if ("problems" in bytes) return bytes
  const path = `contracts/${manifest.id.replace("/", "-")}-contract-${manifest.version}.tgz`
  return { name: contractName(manifest.id), version: `file:${path}`, contract: { path: join(folder, path), bytes } }
}

const write = async (folder: string, { name, version, contract }: Chosen): Promise<UseAnswer> => {
  if (contract !== undefined) {
    await mkdir(join(folder, "contracts"), { recursive: true })
    await writeFile(contract.path, contract.bytes)
  }
  const { from } = await declareDependency(folder, name, version)
  return {
    ...answerOf([]), name, version,
    ...(from === undefined || from === version ? {} : { replaced: { from, to: version } }),
    ...(contract === undefined ? {} : { file: contract.path }),
    next: `${await installCommand(folder)} && extension-kit describe ${name}`,
  }
}

/** Declares the contract package of another plugin as a dev dependency. It installs nothing. */
export async function useContract({ folder, target }: UseRequest): Promise<UseAnswer> {
  const root = resolve(folder)
  if (await readJson(join(root, "package.json")) === undefined) {
    return answerOf([problem("no-package", "--folder", `there is no package.json in ${root}`, "name the folder of a plugin")])
  }
  const chosen = /\.(?:tgz|tar\.gz)$/u.test(target) ? await fromArchive(root, target) : await fromRegistry(root, target)
  return "problems" in chosen ? answerOf(chosen.problems) : await write(root, chosen)
}
