import { createHash } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { packageDigest } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { packArchive, packContract } from "../packing/index.ts"
import type { PackAnswer } from "./answer.ts"
import { defaultLimits, inspectPlugin } from "./check.ts"

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

const opensSomething = ({ opens, state }: Manifest): boolean =>
  Object.values(opens).some((entries: readonly unknown[]) => entries.length > 0)
  || state.some((entry) => entry.allow.includes("read"))

/** Checks first and writes nothing when there are problems. */
export async function packPlugin({ folder, out }: { readonly folder: string; readonly out: string }): Promise<PackAnswer> {
  const { answer, built } = await inspectPlugin(folder, defaultLimits)
  if (built === undefined) return answer
  const { manifest, files } = built
  const target = resolve(out)
  await mkdir(target, { recursive: true })
  const name = manifest.id.replace("/", "-")
  const file = join(target, `${name}-${manifest.version}.tgz`)
  await writeFile(file, await packArchive({ manifest, files }))
  const packed = { ...answer, file, digest: packageDigest(manifest, sha256) }
  if (!opensSomething(manifest)) return packed
  const contract = join(target, `${name}-contract-${manifest.version}.tgz`)
  await writeFile(contract, await packContract(manifest))
  return { ...packed, contract }
}
