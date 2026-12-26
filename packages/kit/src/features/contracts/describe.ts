import { realpath } from "node:fs/promises"
import { extname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Problem } from "@extension-foundation/core"
import { answerOf, executionProblem, installedPackage, isPackageName, problem, readJson, runProbe } from "../authoring/index.ts"
import type { PackageData, ProjectExecution } from "../authoring/index.ts"
import { exampleOf } from "./examples.ts"
import { isReport, shortened } from "./report.ts"
import type { DescribeAnswer, Described, DescribedKind } from "./types.ts"

export interface DescribeRequest extends ProjectExecution {
  readonly folder: string
  /** Without names: every direct dependency that depends on `core`. */
  readonly packages?: readonly string[] | undefined
  readonly find?: string | undefined
  readonly kind?: DescribedKind | undefined
}

// For each package, as long as `check` gives the import of a plugin.
const limitMs = 30_000
const maximumBytes = 256 * 1024
const platform = "@extension-foundation"
const own = new Set([`${platform}/core`, `${platform}/host`, `${platform}/kit`])

// The sibling is a source when the kit runs from its sources and a compiled file when it is installed.
const probe = fileURLToPath(new URL(`./probe${extname(import.meta.url)}`, import.meta.url))

const install = (name: string): string => `run npm install --save-dev ${name}`

const namesOf = (entry: unknown): readonly string[] => typeof entry === "object" && entry !== null ? Object.keys(entry) : []

const usesCore = ({ dependencies, peerDependencies }: PackageData): boolean =>
  [dependencies, peerDependencies].some((entry) => namesOf(entry).includes(`${platform}/core`))

interface Wanted { readonly names: readonly string[]; readonly problems: readonly Problem[]; readonly warnings: readonly Problem[] }

const dependencies = async (folder: string, data: PackageData): Promise<Wanted> => {
  const names = [...new Set([...namesOf(data.dependencies), ...namesOf(data.devDependencies)])].filter((name) => !own.has(name))
  const found = await Promise.all(names.map(async (name) => ({ name, installed: await installedPackage(folder, name) })))
  return {
    names: found.filter(({ installed }) => installed !== undefined && usesCore(installed.data)).map(({ name }) => name).toSorted(),
    problems: [],
    warnings: found.filter(({ installed }) => installed === undefined).map(({ name }) =>
      problem("package-missing", name, "is listed in package.json and not installed", "run npm install")),
  }
}

const asked = async (folder: string, packages: readonly string[]): Promise<Wanted> => {
  const found = await Promise.all(packages.map(async (name) => {
    if (!isPackageName(name)) {
      return problem("bad-shape", name, "is not the name of a package", "name an installed package, such as @acme/projects-contract")
    }
    return await installedPackage(folder, name) === undefined
      ? problem("package-missing", name, "is not installed", install(name)) : name
  }))
  return {
    names: [...new Set(found.filter((entry) => typeof entry === "string"))],
    problems: found.filter((entry) => typeof entry !== "string"), warnings: [],
  }
}

interface Read { readonly described: readonly Described[]; readonly problems: readonly Problem[]; readonly cut: boolean }

const refused = (problems: readonly Problem[]): Read => ({ described: [], problems, cut: false })

const readPackage = async (folder: string, name: string, { find, kind, trustProject, signal }: DescribeRequest): Promise<Read> => {
  const result = await runProbe({
    folder, limitMs, trustProject, signal, at: name, subject: `the package ${name}`, files: "it",
    entry: (marker, guard) => [
      `import { effects } from ${JSON.stringify(guard)}`,
      `import { report } from ${JSON.stringify(probe)}`,
      `import * as exports from ${JSON.stringify(name)}`,
      `report({ exports, effects, ...${JSON.stringify({ marker, find, kind })} })`,
    ].join("\n"),
  })
  if ("problems" in result) return refused(result.problems)
  const { reported } = result
  if (!isReport(reported) || (kind !== undefined && reported.found.some((entry) => entry.kind !== kind))) {
    return refused([problem("bad-report", name, "importing the package did not give a readable list",
      "import it without changing what belongs to JavaScript itself")])
  }
  const { effects, problems, found, cut } = reported
  if (effects.length > 0) {
    return refused([problem("effect-at-import", name, `importing the package called ${[...new Set(effects)].join(", ")}`,
      "move network, timers and writing into the functions that run")])
  }
  const described = shortened(found).map(({ path, id, kind, ...rest }): Described => ({
    id, kind, package: name, export: path.join("."), ...rest, example: exampleOf({ path, id, kind, ...rest }, name),
  }))
  return { described, problems: problems.map((entry) => ({ ...entry, at: name, message: `${entry.at}: ${entry.message}` })), cut }
}

const sortKey = (entry: Described): string => `${entry.id} ${entry.package} ${entry.export}`

/** The first entries by ID that fit into 256 KB together with the rest of the answer. */
const answered = (read: readonly Read[], { problems, warnings }: Wanted): DescribeAnswer => {
  const all = [...problems, ...read.flatMap((entry) => entry.problems)]
  const answer = answerOf(all, warnings)
  const sorted = all.length > 0 ? [] : read.flatMap((entry) => entry.described)
    .toSorted((left, right) => sortKey(left) < sortKey(right) ? -1 : 1)
  let bytes = Buffer.byteLength(JSON.stringify({ ...answer, described: [] }))
  const described: Described[] = []
  for (const entry of sorted) {
    bytes += Buffer.byteLength(JSON.stringify(entry)) + 1
    if (bytes > maximumBytes) break
    described.push(entry)
  }
  const whole = described.length === sorted.length && !read.some((entry) => entry.cut)
  return { ...answer, complete: answer.complete && whole, described }
}

export async function describePackages(request: DescribeRequest): Promise<DescribeAnswer> {
  const refusal = executionProblem(request)
  if (refusal) return { ...answerOf([refusal]), described: [] }
  const data = await readJson(join(request.folder, "package.json"))
  if (data === undefined) {
    const missing = problem("no-package", "--folder", `there is no package.json in ${request.folder}`,
      "name the folder of a plugin")
    return { ...answerOf([missing]), described: [] }
  }
  const folder = await realpath(request.folder)
  const { packages = [] } = request
  const wanted = packages.length === 0 ? await dependencies(folder, data) : await asked(folder, packages)
  const read: Read[] = []
  // One after another: each import runs in a process of its own.
  for (const name of wanted.names) {
    if (request.signal?.aborted) break
    read.push(await readPackage(folder, name, request))
  }
  const stopped = executionProblem(request)
  if (stopped) return { ...answerOf([stopped]), described: [] }
  return answered(read, wanted)
}
