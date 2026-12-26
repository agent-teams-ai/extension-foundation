import { join } from "node:path"
import type { Problem } from "@extension-foundation/core"
import { problem } from "./answer.ts"
import { installedPackage } from "./project.ts"
import { runNode } from "./process.ts"

/** The compiler the templates name; another one may judge types differently. */
export const typescriptVersion = "7.0.2"

export interface Typecheck { readonly problems: readonly Problem[]; readonly warnings: readonly Problem[] }

const reported = /^(?:(.+?)\((\d+),\d+\): )?error (TS\d+): (.*)$/u
const listNeed = "list the need in uses of the contribution"
// The types of `core` name what a file asks for and does not get by these texts.
const missingNeeds: readonly (readonly [text: string, fix: string])[] = [
  ["the file expects a need missing in uses", listNeed],
  ["the file expects a need missing in the operation", "list the need in uses of the operation"],
  ["the file expects another input (map it with input) or a need missing in uses",
    "list the need in uses of the contribution, or map the input of the place with input"],
]

const problemOf = (file: string | undefined, line: string | undefined, message: string): Problem => {
  const at = file === undefined ? "tsconfig.json" : `${file.replaceAll("\\", "/")}:${line}`
  const missing = missingNeeds.find(([text]) => message.includes(text))
  if (missing !== undefined) {
    return problem("missing-need", at, message, missing.at(1) ?? listNeed)
  }
  return problem("type-error", at, message, "correct the type error at this place")
}

const problemsOf = (output: string): readonly Problem[] => {
  const found: { file: string | undefined; line: string | undefined; message: string }[] = []
  for (const line of output.split(/\r?\n/u)) {
    const match = reported.exec(line)
    const last = found.at(-1)
    if (match !== null) {
      const [, file, at, , message = ""] = match
      found.push({ file, line: at, message })
    }
    else if (line.startsWith(" ") && last !== undefined) last.message += ` ${line.trim()}`
  }
  return found.map(({ file, line, message }) => problemOf(file, line, message))
}

/** Runs the compiler that the author installed, never the one of the kit. */
export async function typecheck(folder: string, limitMs: number, signal?: AbortSignal): Promise<Typecheck> {
  const compiler = await installedPackage(folder, "typescript")
  if (compiler === undefined) {
    const found = problem("typescript-missing", "package.json", "TypeScript is not installed",
      `add typescript ${typescriptVersion} to devDependencies and install`)
    return { problems: [found], warnings: [] }
  }
  const version = String(compiler.data.version)
  const warnings = version === typescriptVersion ? [] : [problem("typescript-version", "package.json",
    `TypeScript ${version} is installed`, `use typescript ${typescriptVersion}`)]
  const tsc = join(compiler.folder, "bin", "tsc")
  const result = await runNode({ args: [tsc, "--project", "tsconfig.json", "--noEmit", "--pretty", "false"], cwd: folder, limitMs, signal })
  if (result === undefined || result.exitCode !== 0) {
    const problems = problemsOf(result?.stdout ?? "")
    const failed = problem("type-error", "tsconfig.json", "the compiler did not finish", "run tsc in the plugin folder")
    return { problems: problems.length > 0 ? problems : [failed], warnings }
  }
  return { problems: [], warnings }
}
