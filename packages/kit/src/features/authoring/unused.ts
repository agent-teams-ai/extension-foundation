import { readFile } from "node:fs/promises"
import { extname, join } from "node:path"
import { transform } from "esbuild"
import type { Manifest, Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import { graphOf } from "./graph.ts"
import type { Source } from "./probe.ts"

// Where definitions and needs are written, naming a need is not using it.
const declares = /\bdefine(?:Needs|Operation|State|Point|Item|Event|Capability|Plugin)\s*\(/u

const codeOf = async (folder: string, file: string): Promise<string> => {
  const loader = extname(file) === ".tsx" ? "tsx" : "ts"
  const { code } = await transform(await readFile(join(folder, file), "utf8"), { loader, jsx: "preserve" })
  return declares.test(code) ? "" : code.replaceAll(/^\s*import\s[\s\S]*?["'][^"']*["'];?$/gmu, "")
}

/** How the code of a contribution would name the need; `undefined` when the manifest cannot tell. */
const mention = (manifest: Manifest, id: string): RegExp | undefined => {
  if (id === "host/settings") return /\.settings\b/u
  if (id.startsWith("host/")) return new RegExp(`\\.${id.slice("host/".length)}\\b`, "u")
  const capability = /^[^/]+\/([^/.]+)\.([^/.]+)$/u.exec(id)
  if (capability !== null) {
    const [, point, name] = capability
    return new RegExp(`\\.${point}\\s*\\.\\s*${name}\\b`, "u")
  }
  const own = [...manifest.opens.operations, ...manifest.state].find((entry) => entry.id === id)
  return own?.exportName === undefined ? undefined : new RegExp(`\\b${own.exportName}\\b`, "u")
}

const namesOf = (id: string): string => id.slice(id.lastIndexOf("/") + 1)

/** A need that no file of its contribution names is probably not needed. */
export async function unusedNeeds(folder: string, manifest: Manifest, sources: readonly Source[]): Promise<readonly Problem[]> {
  const found: Problem[] = []
  for (const { id, uses } of manifest.contributes) {
    const files = sources.filter(({ contribution }) => contribution === namesOf(id)).map(({ file }) => file)
    if (files.length === 0 || uses.length === 0) continue
    const inputs = Object.keys(await graphOf(folder, files)).filter((file) => !file.startsWith("../"))
    const code = (await Promise.all(inputs.map((file) => codeOf(folder, file)))).join("\n")
    for (const use of uses) {
      if (mention(manifest, use.id)?.test(code) === false) {
        found.push(problem("unused-need", id, `"${use.id}" is needed and never used`, "remove it from uses"))
      }
    }
  }
  return found
}
