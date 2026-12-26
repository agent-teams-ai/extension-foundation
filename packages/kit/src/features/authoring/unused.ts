import { join } from "node:path"
import type { Manifest, Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import { graphOf } from "./graph.ts"
import type { Source } from "./probe.ts"
import { usageOf } from "./usage.ts"
import type { Usage } from "./usage.ts"

export interface Needed {
  readonly folder: string
  readonly manifest: Manifest
  readonly sources: readonly Source[]
  /** The folders of the installed contract packages. */
  readonly contracts: readonly string[]
}

/** The names that all occur in code that uses the need; `undefined` when nothing tells them. */
const namesOf = (manifest: Manifest, id: string, usage: Usage): readonly string[] | undefined => {
  if (id.startsWith("host/")) return [id.slice("host/".length)]
  const capability = /^[^/]+\/([^/.]+)\.([^/.]+)$/u.exec(id)
  if (capability !== null) {
    const [, point = "", name = ""] = capability
    return [point, name]
  }
  const own = [...manifest.opens.operations, ...manifest.opens.events, ...manifest.state].find((entry) => entry.id === id)
  const exported = own?.exportName ?? usage.defined.get(id)
  return exported === undefined ? undefined : [exported]
}

/** The files of the author that the given files reach. */
const reached = async (folder: string, files: readonly string[]): Promise<readonly string[]> =>
  Object.keys(await graphOf(folder, files))
    .filter((file) => !file.startsWith("../") && !file.includes("node_modules/"))

/** A need that no file of its contribution uses is probably not needed. */
export async function unusedNeeds({ folder, manifest, sources, contracts }: Needed): Promise<readonly Problem[]> {
  const found: Problem[] = []
  const foreign = (await usageOf(contracts.map((contract) => join(contract, "index.js")))).defined
  for (const { id, uses } of manifest.contributes) {
    const name = id.slice(id.lastIndexOf("/") + 1)
    const files = sources.filter((source) => source.kind === "contribution" && source.contribution === name)
      .map(({ file }) => file)
    if (files.length === 0 || uses.length === 0) continue
    const usage = await usageOf((await reached(folder, files)).map((file) => join(folder, file)))
    if (usage.computed) continue
    const known = { ...usage, defined: new Map([...foreign, ...usage.defined]) }
    for (const need of new Set(uses.map((use) => use.id))) {
      if (namesOf(manifest, need, known)?.every((part) => usage.names.has(part)) === false) {
        found.push(problem("unused-need", id, `"${need}" is needed and never used in ${files.join(", ")}`,
          "remove it from uses"))
      }
    }
  }
  return found
}
