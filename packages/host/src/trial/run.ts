import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"
import { describeCapability, http, notify } from "@extension-foundation/core"
import type { JsonSchema, Manifest, Problem } from "@extension-foundation/core"
import { TestClock } from "effect/testing"
import { Value } from "typebox/value"
import type { CapabilityInfo } from "../features/access/contracts/capabilities.ts"
import type { Area, InstallPreview } from "../features/commands/contracts/host.ts"
import { HostError } from "../features/commands/contracts/host-error.ts"
import { oneOwner } from "../features/rights/adapters/one-owner.ts"
import { schedule } from "../features/running/index.ts"
import { createMemoryStorage } from "../features/installations/testing/memory-storage.ts"
import { createMemoryHistory } from "../features/history/testing/memory-history.ts"
import { createMemorySecrets } from "../features/settings/testing/memory-secrets.ts"
import { openHostRuntime } from "../open-host-runtime.ts"
import { answerProblems, answerSource, sample } from "./answers.ts"
import { trialFiles } from "./files.ts"
import { journal } from "./journal.ts"
import { trialNetwork } from "./network.ts"
import { readPlan } from "./plan.ts"
import { trialAnswer } from "./report.ts"
import { refused, runStep } from "./steps.ts"
import { onceSchedules } from "./schedule.ts"
import type { TrialAction, TrialAnswer, TrialPlan } from "./types.ts"

export interface TrialObserver { readonly step?: (at: string) => void }
export interface TrialRequest {
  readonly archive: string
  readonly with?: readonly string[]
  /** Validated native descriptions read from installed contracts by the admitted Kit profile. */
  readonly capabilities?: readonly CapabilityInfo[]
  readonly events?: readonly { readonly id: string; readonly data: JsonSchema }[]
  readonly plan?: unknown
}
// describeCapability owns the algorithm prefix; its hash callback returns only hexadecimal bytes.
const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")
const owner = { kind: "person", id: "trial-owner" } as const
const problem = (code: string, at: string, message: string, fix: string): Problem => ({ code, at, message, fix })


const defaultActions = (manifest: Manifest): readonly (TrialAction | Problem)[] => manifest.opens.operations.map((operation) => {
  const input = sample(operation.input)
  return input === undefined ? problem("sample-missing", operation.id, "the operation has no valid generated input", "supply an explicit call input in try.json.steps")
    : { call: operation.id, input }
})
const planProblems = (actions: readonly TrialAction[], manifests: readonly Manifest[], events: TrialRequest["events"]): readonly Problem[] => actions.flatMap((action, index) => {
  const schema = "call" in action ? manifests.flatMap((manifest) => manifest.opens.operations).find((entry) => entry.id === action.call)?.input
    : "emit" in action ? [...manifests.flatMap((manifest) => manifest.opens.events), ...events ?? []].find((entry) => entry.id === action.emit)?.data : undefined
  if ("after" in action) { return [] }
  if (schema === undefined) { return [problem("plan-target", `try.json.steps[${index}]`, "the target is not in the installed contracts", "use describe to find an operation or event")] }
  return Value.Check(schema, "call" in action ? action.input : action.data) ? []
    : [problem("plan-input", `try.json.steps[${index}]`, "the input does not fit the target schema", "supply an input matching the described schema")]
})

async function install(area: Area, previews: readonly InstallPreview[]): Promise<void> {
  const pending = [...previews]
  const installed = new Set<string>()
  while (pending.length) {
    const at = pending.findIndex(({ manifest }) => manifest.requires.every((need) => need.optional || installed.has(need.plugin)))
    const entry = pending.at(at)
    if (at < 0 || entry === undefined) { throw new HostError("requirements-missing") }
    const review = await area.preview(entry.source, owner)
    const result = await area.install(review.preview, owner, "fresh")
    if (result.status === "refused") { throw new HostError(result.code) }
    if (result.status !== "selected") { throw new HostError("plugin-busy") }
    const firstFresh = result.action === "install" && review.update === undefined && review.reuse === undefined && review.choices.includes("fresh")
    if (result.adoption !== "matched" && !(firstFresh && result.adoption === "not-established")) { throw new HostError("plugin-busy") }
    installed.add(entry.manifest.id); pending.splice(at, 1)
  }
}
async function settings(area: Area, manifest: Manifest, plan: TrialPlan) {
  for (const audience of ["everyone", "person"]) {
    const values = Object.fromEntries(Object.entries(plan.settings).filter(([name]) => manifest.settings.some((entry) => entry.name === name && entry.for === audience)))
    if (Object.keys(values).length) { await area.saveSettings(manifest.id, values, owner) }
  }
}

function describeSteps(previews: readonly InstallPreview[], plan: TrialPlan, events: TrialRequest["events"], problems: Problem[]) {
  const primary = previews.at(-1)
  if (!primary) { throw new HostError("package-missing") }
  const manifests = previews.map(({ manifest }) => manifest)
  const defaults = plan.steps === undefined ? defaultActions(primary.manifest) : []
  for (const entry of defaults) { if ("code" in entry) { problems.push(entry) } }
  const actions = plan.steps ?? defaults.filter((entry): entry is TrialAction => !("code" in entry))
  const missing = previews.flatMap(({ manifest }) => manifest.requires.filter((need) => !need.optional && !manifests.some((entry) => entry.id === need.plugin)).map((need) => need.plugin))
  if (missing.length) { problems.push(problem("requirements-missing", "--with", `required plugins are missing: ${missing.join(", ")}`, "use kit use for their contracts and --with for each plugin archive")) }
  for (const name of Object.keys(plan.settings)) { if (!primary.manifest.settings.some((entry) => entry.name === name)) { problems.push(problem("plan-setting", `try.json.settings.${name}`, "the setting is not declared", "use a declared setting name")) } }
  problems.push(...planProblems(actions, manifests, events))
  return { primary, manifests, actions }
}

/** Opens exactly the real Host graph; only its outer data and effect adapters are disposable. */
export async function runTrial(request: TrialRequest, observer: TrialObserver = {}): Promise<TrialAnswer> {
  const parsed = readPlan(request.plan)
  const fallback: TrialPlan = { answers: {}, settings: {}, permissions: "ask", steps: [] }
  if ("problems" in parsed) { return trialAnswer(fallback, [], parsed.problems) }
  const { plan } = parsed
  const infos = [...request.capabilities ?? [], describeCapability(http.request, sha256)]
  if (!infos.some((entry) => entry.id === "host/notify")) { infos.push(describeCapability(notify, sha256)) }
  const invalid = answerProblems(plan, infos)
  if (invalid.length) { return trialAnswer(plan, [], invalid) }
  const seen = journal()
  const answer = answerSource(plan, infos)
  const supplied = new Set(Object.keys(plan.answers))
  const once = onceSchedules()
  const history = createMemoryHistory()
  let finished: string[] = []
  const opened = await openHostRuntime({
    storage: createMemoryStorage(), files: trialFiles(seen.changed), rights: oneOwner(owner.id), secrets: createMemorySecrets(),
    history: { ...history, append: async (line) => { await history.append(line); if (line.kind === "finished" && seen.take(line.result) !== undefined) { finished.push(line.result) } } },
    capabilities: {
      list: () => infos.filter((entry) => entry.id !== "host/http.request"),
      run: async (id, input) => {
        const source = supplied.has(id) ? "plan" : "sample"
        seen.addCapability(id, input, source)
        return answer(id).value
      },
    },
    events: (request.events ?? []).map((event) => ({ kind: "event", ...event })),
  }, TestClock.layer(), { send: trialNetwork(answer, seen), schedule: plan.steps === undefined ? once.schedule : schedule })
  const problems: Problem[] = []
  try {
    const area = await opened.host.area("trial")
    const paths = [...request.with ?? [], request.archive]
    const previews = await Promise.all(paths.map((file) => area.preview(pathToFileURL(file).href, owner)))
    const { primary, manifests, actions } = describeSteps(previews, plan, request.events, problems)
    if (problems.length) { return trialAnswer(plan, [], problems, seen.retention()) }
    await install(area, previews)
    await settings(area, primary.manifest, plan)
    const stepEnv = { area, owner, manifests, infos, plan, seen, clock: opened.run,
      finished: { read: () => finished, reset: () => { finished = [] } } }
    for (const [index, action] of actions.entries()) {
      const at = `steps[${index}]`
      observer.step?.(at)
      seen.retain(await runStep(stepEnv, action, at))
    }
    if (plan.steps === undefined) {
      await opened.run(TestClock.adjust(0))
      if (once.registered()) {
        observer.step?.("schedules")
        seen.retain(await runStep(stepEnv, { after: "1m" }, "schedules", () => opened.run(once.once())))
      }
    }
  } catch (error) {
    const { code } = refused(error)
    problems.push(problem(code, "trial", "the trial could not complete", "check the installed archives, plan and Host version"))
  } finally {
    const cleanup = await opened.host.close()
    if (!cleanup.complete || !cleanup.settled) { problems.push(problem("cleanup-pending", "trial", "the trial still has unfinished cleanup", "inspect the trial process before retrying")) }
  }
  return trialAnswer(plan, seen.steps(), problems, seen.retention())
}
