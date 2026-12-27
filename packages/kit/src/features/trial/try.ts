import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { Problem } from "@extension-foundation/core"
import { isProcessRuntimeError } from "node-or-bun"
import { answerOf, executionProblem, installedPackage, packPlugin, problem, runNode } from "../authoring/index.ts"
import { trialContracts } from "./contracts.ts"
import { readTrialReport } from "./report.ts"
import type { TryAnswer, TryRequest } from "./types.ts"
import { endedAnswer } from "./progress.ts"
import { trialEntry } from "./entry.ts"

const failed = (problems: readonly Problem[], warnings: readonly Problem[] = []): TryAnswer => ({
  ...answerOf(problems, warnings), steps: [], omitted: { steps: 0, entries: 0 }, profile: "trusted-local-project", permissions: "ask",
})
const version = (value: unknown): string | undefined => {
  const [, majorMinor] = typeof value === "string" ? /^(\d+\.\d+)\.\d+(?:[-+].*)?$/u.exec(value) ?? [] : []
  return majorMinor
}
async function hostProblem(folder: string): Promise<Problem | undefined> {
  const [host, core] = await Promise.all([installedPackage(folder, "@extension-foundation/host"), installedPackage(folder, "@extension-foundation/core")])
  if (!host) return problem("host-missing", "package.json", "the trial project has no installed Host", "run npm install --save-dev @extension-foundation/host")
  if (!version(core?.data.version) || version(host.data.version) !== version(core?.data.version)) return problem("host-version", "package.json",
    "Host and core must have the same major and minor version", "install the matching Host version in this project")
  return undefined
}
async function planOf(file: string | undefined): Promise<{ readonly plan?: unknown; readonly problems: readonly Problem[] }> {
  if (!file) return { problems: [] }
  try {
    if ((await stat(file)).size > 10 * 1024 * 1024) throw new Error("large")
    const plan: unknown = JSON.parse(await readFile(file, "utf8"))
    return { plan, problems: [] }
  } catch {
    return { problems: [problem("plan-invalid", file, "the plan is unreadable, invalid JSON or larger than 10 MB", "supply a valid try.json plan below the size limit")] }
  }
}

/** The child resolves the public Host entry from the explicitly admitted project's own installation. */
async function trial(request: TryRequest, folder: string, directory: string): Promise<TryAnswer> {
  const badHost = await hostProblem(folder)
  if (badHost) return failed([badHost])
  const planned = await planOf(request.plan === undefined ? undefined : resolve(folder, request.plan))
  if (planned.problems.length) return failed(planned.problems)
  const packed = await packPlugin({ folder, out: join(directory, "packed"), trustProject: request.trustProject, signal: request.signal })
  if (!packed.ok) return failed(packed.problems, packed.warnings)
  if (!packed.file) return failed([problem("bad-report", "pack", "packing returned no complete archive", "check the project and pack report")], packed.warnings)
  const described = await trialContracts(folder, { trustProject: request.trustProject, signal: request.signal })
  if ("problems" in described) return failed(described.problems)
  const mode = typeof planned.plan === "object" && planned.plan !== null && "permissions" in planned.plan && planned.plan.permissions === "ask" ? "ask" : "simulated-session"
  const marker = `kit-trial-${randomUUID()}:`
  const input = join(directory, "request.json")
  await writeFile(input, JSON.stringify({ archive: packed.file, with: (request.with ?? []).map((file) => resolve(folder, file)),
    ...described.contracts, ...(planned.plan === undefined ? {} : { plan: planned.plan }) }), { flag: "wx" })
  const result = await runNode({ args: ["--input-type=module", "--eval", trialEntry(marker, join(directory, "progress.json")), input], cwd: folder, limitMs: 60_000, signal: request.signal })
  if (!result) return endedAnswer(directory, "timeout", packed.warnings, mode)
  if (result.exitCode !== 0) return endedAnswer(directory, "process-ended", packed.warnings, mode)
  const answer = readTrialReport(result.stdout, marker)
  if (!answer && !result.stdout.includes(marker)) return endedAnswer(directory, "process-ended", packed.warnings, mode)
  return answer ?? failed([problem("bad-report", "trial",
    "the process did not supply exactly one complete trial report", "check code that writes directly to the process streams or exits it")])
}

export async function tryPlugin(request: TryRequest): Promise<TryAnswer> {
  const refused = executionProblem(request)
  if (refused) return failed([refused])
  let directory: string | undefined
  let retain = false
  try {
    directory = await realpath(await mkdtemp(join(tmpdir(), "kit-trial-")))
    return await trial(request, await realpath(request.folder), directory)
  } catch (error) {
    retain = isProcessRuntimeError(error) && error.code === "cleanup"
    const code = retain ? "cleanup-failed" : request.signal?.aborted ? "cancelled" : isProcessRuntimeError(error) && error.code === "output-limit" ? "bad-report" : "trial-failed"
    return failed([problem(code, "trial", "the trial could not complete its process and report", "check the project, installed Host and bounded process output")])
  } finally {
    if (directory !== undefined && !retain) await rm(directory, { recursive: true, force: true })
  }
}
