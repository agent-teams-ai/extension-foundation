import { join, resolve } from "node:path"
import { isPluginId, isVersion, pluginPackageName, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { answerOf, opensSomething, problem, readJson } from "../authoring/index.ts"
import { artifactDirectory, ContractReferenceError, contractInput, maximumContractInput, OutputConflict, outputDirectory, packContract, publishFile, regularBytes } from "../packing/index.ts"
import { readArchive } from "../packing/index.ts"
import { declareDependency, installCommand, ManifestConflict } from "./manifest-file.ts"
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
  readonly contract?: { readonly directory: string; readonly bytes: Uint8Array; readonly input: Uint8Array }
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
    if (error instanceof ContractReferenceError) return { problems: [problem(error.code, error.operation, error.message,
      "rebuild the plugin with the required public owner contract installed")] }
    return { problems: [problem("bad-archive", file, error instanceof Error ? error.message : String(error),
      "pack the plugin again with extension-kit pack")] }
  }
}

const fromArchive = async (file: string): Promise<Choice> => {
  const reading = await readArchive(resolve(file))
  if ("problems" in reading) return reading
  const { manifest } = reading
  // A manifest is not an attestation that an owner export denotes the recorded
  // descriptor. Do not publish an SDK until trusted owner verification exists.
  if (manifest.opens.operations.some((operation) => (operation.contractReferences?.entries.length ?? 0) > 0)) {
    return refused("contract-owner-unverified", file, "owner references have not been verified in a trusted project",
      "verify the installed owner exports through a trusted describe before generating this contract")
  }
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
  const input = contractInput(manifest)
  if (input.length > maximumContractInput) {
    return refused("contract-input-too-large", file, "the reproducible contract input exceeds 1 MiB",
      "reduce the opened contract before using this archive")
  }
  const directory = `contracts/${artifactDirectory(manifest.id, manifest.version)}`
  return { name: contractName(manifest.id), version: `file:${directory}/contract.tgz`, contract: { directory, bytes, input } }
}

const publishInput = async (path: string, input: Uint8Array, contract: Uint8Array): Promise<void> => {
  try { await publishFile(path, input) } catch (error) {
    if (!(error instanceof OutputConflict)) throw error
    // Unchanged contract bytes may have a different incidental source title or file inventory.
    let same = false
    try {
      const read = readManifest(await regularBytes(path, maximumContractInput))
      same = read.ok && Buffer.from(await packContract(read.manifest)).equals(contract)
    } catch { /* Invalid or unreadable recorded input remains a conflict. */ }
    if (!same) throw error
  }
}

const write = async (folder: string, { name, version, contract }: Chosen): Promise<UseAnswer> => {
  let path: string | undefined
  try {
    if (contract !== undefined) {
      const directory = await outputDirectory(folder, contract.directory)
      path = join(directory, "contract.tgz")
      // Publish both complete files before a dependency can point at the archive.
      await publishFile(path, contract.bytes)
      await publishInput(join(directory, "source.json"), contract.input, contract.bytes)
    }
    const { from } = await declareDependency(folder, name, version)
    return {
      ...answerOf([]), name, version,
      ...(from === undefined || from === version ? {} : { replaced: { from, to: version } }),
      ...(path === undefined ? {} : { file: path }),
      next: `${await installCommand(folder)}\nAfter reviewing the project and its dependencies, run extension-kit describe --trust-project ${name}`,
    }
  } catch (error) {
    if (error instanceof OutputConflict) return answerOf([problem("contract-conflict", error.path, error.message,
      "choose a new version or resolve the conflicting local file explicitly; no dependency was changed")])
    if (error instanceof ManifestConflict) return answerOf([problem("manifest-conflict", error.path, error.message,
      "retry after the competing edit finishes; only remove a Kit lock after confirming its writer has stopped")])
    throw error
  }
}

/** Declares the contract package of another plugin as a dev dependency. It installs nothing. */
export async function useContract({ folder, target }: UseRequest): Promise<UseAnswer> {
  const root = resolve(folder)
  if (await readJson(join(root, "package.json")) === undefined) {
    return answerOf([problem("no-package", "--folder", `there is no package.json in ${root}`, "name the folder of a plugin")])
  }
  const chosen = /\.(?:tgz|tar\.gz)$/u.test(target) ? await fromArchive(target) : await fromRegistry(root, target)
  return "problems" in chosen ? answerOf(chosen.problems) : await write(root, chosen)
}
