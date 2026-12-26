import { stat } from "node:fs/promises"
import { delimiter, dirname, join } from "node:path"
import { env, execPath } from "node:process"
import { isVersion } from "@extension-foundation/core"
import type { Problem } from "@extension-foundation/core"
import { problem, runNode } from "../authoring/index.ts"

const limitMs = 60_000

const isFile = (path: string): Promise<boolean> => stat(path).then((found) => found.isFile(), () => false)

/** npm is run as a script of Node, which works where `npm` is a shell script or a `.cmd` file. */
const npmScript = async (): Promise<string | undefined> => {
  const script = join("node_modules", "npm", "bin", "npm-cli.js")
  const variables = new Map(Object.entries(env))
  const folders = [dirname(execPath), ...(variables.get("PATH") ?? variables.get("Path") ?? "").split(delimiter)]
  for (const folder of folders) {
    for (const path of [join(folder, script), join(folder, "..", "lib", script)]) {
      if (await isFile(path)) return path
    }
  }
  return undefined
}

export type Latest = { readonly version: string } | { readonly problems: readonly Problem[] }

const failed = (code: string, name: string, message: string, fix: string): Latest =>
  ({ problems: [problem(code, name, message, fix)] })

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** The latest version of a package, as `npm view` in this folder says it. */
export async function latestVersion(folder: string, name: string): Promise<Latest> {
  const npm = await npmScript()
  if (npm === undefined) return failed("npm-missing", name, "npm was not found", "add the version: <owner>/<name>@<version>")
  const result = await runNode({ registry: true, args: [npm, "view", name, "version", "--json"], cwd: folder, limitMs })
  const version = result?.exitCode === 0 ? parsed(result.stdout) : undefined
  if (typeof version === "string" && isVersion(version)) return { version }
  if (`${result?.stdout}${result?.stderr}`.includes("E404")) {
    return failed("unknown-package", name, "npm does not know this package",
      "check the ID of the plugin, or give the archive of the plugin instead")
  }
  return failed("npm-failed", name, "npm view did not give a version", `run npm view ${name} version, or add @<version>`)
}
