import { createHash } from "node:crypto"
import { join, resolve } from "node:path"
import { packageDigest } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { artifactDirectory, ContractReferenceError, OutputConflict, outputDirectory, packArchive, packContract, publishFile } from "../packing/index.ts"
import { answerOf, problem } from "./answer.ts"
import type { PackAnswer } from "./answer.ts"
import { cancelled } from "./execution.ts"
import type { ProjectExecution } from "./execution.ts"
import { inspectPlugin } from "./check.ts"

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

export const opensSomething = ({ opens, state }: Manifest): boolean =>
  Object.values(opens).some((entries: readonly unknown[]) => entries.length > 0)
  || state.some((entry) => entry.allow.includes("read"))

/** Checks first and writes nothing when there are problems. */
export async function packPlugin(request: ProjectExecution & { readonly folder: string; readonly out: string }): Promise<PackAnswer> {
  const { out, signal } = request
  const { answer, built } = await inspectPlugin(request)
  if (built === undefined) return answer
  const { manifest, files } = built
  const target = resolve(out)
  // Complete every in-memory artifact before publishing anything from this run.
  const published: string[] = []
  try {
    const archive = await packArchive({ manifest, files })
    signal?.throwIfAborted()
    const contractBytes = opensSomething(manifest) ? await packContract(manifest) : undefined
    signal?.throwIfAborted()
    const directory = await outputDirectory(target, artifactDirectory(manifest.id, manifest.version))
    const file = join(directory, "plugin.tgz")
    await publishFile(file, archive, signal)
    published.push(file)
    signal?.throwIfAborted()
    const packed = { ...answer, file, digest: packageDigest(manifest, sha256) }
    if (contractBytes === undefined) return packed
    const contract = join(directory, "contract.tgz")
    await publishFile(contract, contractBytes, signal)
    published.push(contract)
    signal?.throwIfAborted()
    return { ...packed, contract }
  } catch (error) {
    if (signal?.aborted && error === signal.reason) {
      return answerOf([cancelled(published)], answer.warnings)
    }
    if (error instanceof ContractReferenceError) return answerOf([problem(error.code, error.operation, error.message,
      "rebuild from the owner source with the required public contract installed")], answer.warnings)
    if (!(error instanceof OutputConflict)) throw error
    return answerOf([problem("output-conflict", error.path, error.message,
      "choose a new version or output directory; resolve the existing artifact explicitly")], answer.warnings)
  }
}
