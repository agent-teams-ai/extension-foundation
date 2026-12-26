import { createHash } from "node:crypto"
import { join } from "node:path"
import { build } from "esbuild"
import type { Manifest, Problem } from "@extension-foundation/core"
import type { Source } from "./probe.ts"
import { problem } from "./answer.ts"

export interface Output {
  readonly files: ReadonlyMap<string, Uint8Array>
  readonly list: Manifest["files"]
  readonly problems: readonly Problem[]
}

/** One file that runs without `node_modules`; no comments, so that no local path gets into it. */
const logicFile = async (folder: string, file: string): Promise<Uint8Array> => {
  const result = await build({
    entryPoints: [join(folder, file)], absWorkingDir: folder, bundle: true, write: false, format: "esm",
    platform: "neutral", mainFields: ["module", "main"], minifyWhitespace: true, legalComments: "none", logLevel: "silent",
  })
  const [built] = result.outputFiles
  if (built === undefined) throw new Error(`${file} built into nothing`)
  return built.contents
}

const entryOf = (path: string, bytes: Uint8Array): Manifest["files"][number] =>
  ({ path, size: bytes.length, digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`, purpose: "logic" })

export async function buildOutput(folder: string, sources: readonly Source[]): Promise<Output> {
  const files = new Map<string, Uint8Array>()
  const problems: Problem[] = []
  for (const { contribution, file, view } of sources) {
    if (view !== undefined) throw new Error("views cannot be built yet")
    try {
      files.set(`logic/${contribution}.js`, await logicFile(folder, file))
    } catch (error) {
      if (!(error instanceof Error && "errors" in error)) throw error
      problems.push(problem("load-failed", file, error.message, "import only what a plugin may use"))
    }
  }
  const list = [...files].map(([path, bytes]) => entryOf(path, bytes))
    .toSorted((left, right) => (left.path < right.path ? -1 : 1))
  return { files, list, problems }
}
