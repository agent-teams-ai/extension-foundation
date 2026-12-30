import { createHash } from "node:crypto"
import { stdout } from "node:process"
import { canonicalJson, describePlugin, isDescribed } from "@extension-foundation/core"
import type { DescribeInput, Json, JsonSchema, Manifest, ManifestContractEntry, Plugin, Problem, Step } from "@extension-foundation/core"
import { Compile } from "typebox/compile"
import { effects } from "./guard.ts"
import type { OwnerInput } from "./owner-inputs.ts"

/** A file of the plugin that a contribution or a step of a state loads, as the plugin names it. */
export type Source =
  | {
    readonly kind: "contribution"
    readonly contribution: string
    /** Relative to the plugin folder. */
    readonly file: string
    readonly view?: { readonly index: number; readonly styles: "shared" | "own" | "frame" }
  }
  /** `state` is the last part of the state ID. */
  | { readonly kind: "step"; readonly state: string; readonly step: string; readonly file: string }

export type Probed =
  | { readonly ok: true; readonly manifest: Manifest; readonly sources: readonly Source[]; readonly effects: readonly string[] }
  | { readonly ok: false; readonly problems: readonly Problem[]; readonly effects: readonly string[] }

export interface ProbeInput extends Pick<DescribeInput, "plugin" | "definitions" | "identity" | "installed"> {
  readonly marker: string
  readonly owners?: readonly (Omit<OwnerInput, "runtime"> & { readonly exports: Readonly<Record<string, unknown>> })[]
}

type Loader = () => Promise<unknown>

/** The loaders of `plugin.ts` are replaced by ones that only say which file they would load. */
const fileNamed = async (load: Loader): Promise<string | undefined> => {
  const loaded = await load().catch(() => undefined)
  const mark = (loaded as { readonly default?: { readonly kitLoad?: unknown } } | undefined)?.default?.kitLoad
  return typeof mark === "string" ? mark : undefined
}

interface Stepped { readonly id: string; readonly steps: Readonly<Record<string, Loader>> }
const isStepped = (value: unknown): value is Stepped =>
  isDescribed(value) && value.kind === "state" && "steps" in value

const stepSources = async (definitions: DescribeInput["definitions"], sources: Map<Loader, Source>): Promise<void> => {
  for (const { id, steps } of definitions.map(([, value]) => value).filter(isStepped)) {
    const state = id.slice(id.lastIndexOf("/") + 1)
    for (const [step, load] of Object.entries(steps)) {
      const file = await fileNamed(load)
      if (file !== undefined) sources.set(load, { kind: "step", state, step, file })
    }
  }
}

const sourcesOf = async ({ plugin, definitions }: ProbeInput): Promise<ReadonlyMap<Loader, Source>> => {
  const sources = new Map<Loader, Source>()
  await stepSources(definitions, sources)
  for (const { name, load, views = [] } of plugin.contributes) {
    const loaders = [
      ...(load === undefined ? [] : [{ load, view: undefined }]),
      ...views.map(({ load, styles }, index) => ({ load, view: { index: index + 1, styles } })),
    ]
    for (const { load, view } of loaders) {
      const file = await fileNamed(load)
      if (file !== undefined) sources.set(load, { kind: "contribution", contribution: name, file, ...(view === undefined ? {} : { view }) })
    }
  }
  return sources
}

const logicPath = (source: Source): string =>
  source.kind === "step" ? `steps/${source.state}.${source.step}.js` : `logic/${source.contribution}.js`

const viewPath = (source: Source): string | undefined =>
  source.kind === "step" ? undefined : `views/${source.contribution}.${source.view?.index ?? 1}.web.js`

type OwnerExport = Omit<OwnerInput, "runtime"> & { readonly exports: Readonly<Record<string, unknown>> }

/** Only inspect data properties of exports from imports already present in the source graph. */
const publicPaths = (owner: OwnerExport): readonly { readonly value: unknown; readonly path: readonly string[] }[] => {
  const entries = Object.entries(owner.exports).map(([name, value]) => ({ value, path: [name] }))
  return entries.flatMap((entry) => {
    if (isDescribed(entry.value)) return [entry]
    if (typeof entry.value !== "object" || entry.value === null || Array.isArray(entry.value)) return []
    const value = entry.value
    return Object.entries(Object.getOwnPropertyDescriptors(value)).flatMap(([name, property]) =>
      "value" in property && isDescribed(property.value) ? [{ value: property.value, path: [...entry.path, name] }] : [])
  })
}

interface DefinedOperation { readonly kind: "operation"; readonly id: string; readonly of: readonly unknown[] }
const isDefinedOperation = (value: unknown): value is DefinedOperation => isDescribed(value) && value.kind === "operation" &&
  "id" in value && typeof value.id === "string" && "of" in value && Array.isArray(value.of)

const referencesOf = (input: ProbeInput, manifest: Manifest): { readonly manifest: Manifest; readonly problems: readonly Problem[] } => {
  const owners = (input.owners ?? []).flatMap((owner) => publicPaths(owner).map(({ value, path }) => ({ owner, value, path })))
  const definitions = new Map(input.definitions.flatMap(([, value]) => isDefinedOperation(value) ? [[value.id, value] as const] : []))
  const problems: Problem[] = []
  for (const contribution of input.plugin.contributes) {
    const target = contribution.refs.find((ref) => "id" in ref && ref.id === contribution.target)
    if (target === undefined || contribution.target.startsWith("host/") || contribution.target.startsWith(`${input.plugin.id}/`)) continue
    const matches = owners.filter((candidate) => candidate.value === target)
    if (matches.length !== 1) problems.push({ code: matches.length === 0 ? "owner-unresolved" : "owner-ambiguous", at: contribution.name,
      message: `contribution target "${contribution.target}" has ${matches.length} public owner exports`,
      fix: "import one public target descriptor from its declared installed contract package" })
  }
  const operations = manifest.opens.operations.map((operation) => {
    if (operation.uses.length === 0) return operation
    const definition = definitions.get(operation.id)
    const byId = new Map<string, ManifestContractEntry>()
    for (const source of definition?.of ?? []) {
      if (isDescribed(source) && source.kind === "settings") {
        const registered: unknown = input.plugin.settings
        if (source !== registered || (manifest.publicSettings?.fields.length ?? 0) === 0) {
          problems.push({ code: "settings-projection-unavailable", at: operation.id,
            message: "the operation uses settings without an approved safe public type projection",
            fix: "mark the required safe field types publicType, or remove settings from the opened operation" })
        } else byId.set("host/settings", { id: "host/settings", kind: "settings", local: true })
        continue
      }
      if (!isDescribed(source) || !("id" in source) || typeof source.id !== "string" ||
        !(source.kind === "operation" || source.kind === "capability" || source.kind === "state")) {
        problems.push({ code: "owner-unresolved", at: operation.id, message: `an operation dependency has no public owner`, fix: "export its public descriptor from an installed contract package" })
        continue
      }
      const local = definitions.get(source.id)
      if (source.kind === "operation" && local !== undefined) {
        if (local !== source || local.id === operation.id) {
          problems.push({ code: "owner-conflict", at: operation.id, message: `local dependency "${source.id}" is ambiguous or recursive`, fix: "use one exported non-recursive operation" })
        } else byId.set(source.id, { id: source.id, kind: "operation", local: true })
        continue
      }
      const matches = owners.filter((candidate) => candidate.value === source)
      if (matches.length !== 1) {
        problems.push({ code: matches.length === 0 ? "owner-unresolved" : "owner-ambiguous", at: operation.id,
          message: `dependency "${source.id}" has ${matches.length} public owner exports`, fix: "use one public export from the installed owner contract" })
        continue
      }
      const match = matches.at(0)
      if (match === undefined) continue
      const reference = { id: source.id, kind: source.kind, package: match.owner.package, version: match.owner.version,
        entry: match.owner.entry, path: match.path, digest: match.owner.digest, closure: match.owner.closure }
      const previous = byId.get(source.id)
      if (previous !== undefined && JSON.stringify(previous) !== JSON.stringify(reference)) {
        problems.push({ code: "owner-conflict", at: operation.id, message: `dependency "${source.id}" has conflicting owners`, fix: "use one owner contract" })
      } else byId.set(source.id, reference)
    }
    const entries = [...byId.values()].toSorted((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    return { ...operation, contractReferences: { format: 1 as const, entries } }
  })
  return { manifest: { ...manifest, opens: { ...manifest.opens, operations } }, problems }
}

const describe = async (input: ProbeInput): Promise<Probed> => {
  const { plugin, definitions, identity, installed } = input
  const sources = await sourcesOf(input)
  const described = describePlugin({
    plugin, definitions, installed,
    identity: { ...identity, title: identity.title || plugin.id.split("/").at(-1) || plugin.id },
    fileOf: (load) => {
      const source = sources.get(load)
      return source === undefined ? undefined : logicPath(source)
    },
    viewOf: (load) => {
      const source = sources.get(load)
      const web = source === undefined ? undefined : viewPath(source)
      return web === undefined ? undefined : { web, html: false }
    },
    environment: [], files: [], sha256: (text) => createHash("sha256").update(text).digest("hex"),
  })
  if (!described.ok) return { ok: false, problems: described.problems, effects }
  const referenced = referencesOf(input, described.manifest)
  return referenced.problems.length === 0
    ? { ok: true, manifest: referenced.manifest, sources: [...sources.values()], effects }
    : { ok: false, problems: referenced.problems, effects }
}

export async function report(input: ProbeInput): Promise<void> {
  const probed = await describe(input)
  stdout.write(`\n${input.marker}${JSON.stringify(probed)}`)
}

export interface StepsOfState {
  readonly state: string
  /** The present schema of the values. */
  readonly schema: JsonSchema
  /** `file` is the path in the package; `load` imports the built file at that path. */
  readonly steps: readonly { readonly name: string; readonly file: string; readonly load: Loader }[]
}

export interface StepFinding {
  readonly code: "step-shape" | "step-example" | "step-result" | "step-one-way"
  readonly state: string
  readonly step: string
  /** The built file of the step. */
  readonly file: string
  readonly message: string
}

interface Loaded {
  readonly name: string
  readonly file: string
  readonly step: Step<Json, Json> | undefined
  readonly why: string
  /** Says that the code of this step runs now. */
  readonly enter: () => void
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error)

/** A value as the Host would store it and read it again. */
const stored = (value: unknown): Json => {
  const text: string | undefined = JSON.stringify(value)
  if (text === undefined) throw new TypeError("the step answers no JSON value")
  return JSON.parse(text) as Json
}

const isStep = (value: unknown): value is Step<Json, Json> => isDescribed(value) && value.kind === "step"
  && "up" in value && typeof value.up === "function"
  && "down" in value && (typeof value.down === "function" || value.down === "not-possible")
  && "examples" in value && Array.isArray(value.examples) && value.examples.length > 0

const loadStep = async ({ name, file, load }: StepsOfState["steps"][number], enter: () => void): Promise<Loaded> => {
  const loaded = { name, file, enter, step: undefined }
  try {
    enter()
    const module = await load() as { readonly default?: unknown }
    return isStep(module.default) ? { ...loaded, step: module.default, why: "" }
      : { ...loaded, why: "the default export is not made by defineStep" }
  } catch (error) {
    return { ...loaded, why: `it cannot be loaded: ${messageOf(error)}` }
  }
}

/** What is wrong with one example on the way there and back. */
const roundTrip = async ({ up, down }: Step<Json, Json>, enter: () => void, example: Json): Promise<string | undefined> => {
  try {
    enter()
    const now = stored(await up(stored(example), {}))
    if (down === "not-possible") return undefined
    const back = stored(await down(now, {}))
    return canonicalJson(back) === canonicalJson(stored(example))
      ? undefined : `down(up(${JSON.stringify(example)})) gives ${JSON.stringify(back)}`
  } catch (error) {
    return `the example ${JSON.stringify(example)} fails: ${messageOf(error)}`
  }
}

/** What is wrong with one example taken through this step and all later ones; a failure of its own `up` is not. */
const result = async (chain: readonly Loaded[], fits: (value: Json) => boolean, example: Json) => {
  let value = stored(example)
  for (const [index, { name, step, enter }] of chain.entries()) {
    if (step === undefined) return undefined
    try {
      enter()
      value = stored(await step.up(value, {}))
    } catch (error) {
      return index === 0 ? undefined : `the example ${JSON.stringify(example)} fails in the later step "${name}": ${messageOf(error)}`
    }
  }
  return fits(value) ? undefined : `the example ${JSON.stringify(example)} ends as ${JSON.stringify(value)}, which the schema refuses`
}

const firstOf = async (examples: readonly Json[], judge: (example: Json) => Promise<string | undefined>) => {
  for (const example of examples) {
    const found = await judge(example)
    if (found !== undefined) return found
  }
  return undefined
}

const findingsOf = async (chain: readonly Loaded[], fits: (value: Json) => boolean) => {
  const [first] = chain
  const step = first?.step
  if (first === undefined || step === undefined) return [{ code: "step-shape" as const, message: first?.why ?? "" }]
  const example = await firstOf(step.examples, (value) => roundTrip(step, first.enter, value))
  const unfit = await firstOf(step.examples, (value) => result(chain, fits, value))
  return [
    ...(example === undefined ? [] : [{ code: "step-example" as const, message: example }]),
    ...(unfit === undefined ? [] : [{ code: "step-result" as const, message: unfit }]),
    ...(step.down === "not-possible"
      ? [{ code: "step-one-way" as const, message: "a person who goes back loses what was written since the update" }] : []),
  ]
}

/** Runs the examples of every step. Before it runs a step it says which, so that one that never ends is named. */
export async function runSteps({ states, marker }: { readonly states: readonly StepsOfState[]; readonly marker: string }) {
  const findings: StepFinding[] = []
  const checked: string[] = []
  for (const [stateAt, { state, schema, steps }] of states.entries()) {
    const validator = Compile(schema)
    const loaded: Loaded[] = []
    for (const [index, step] of steps.entries()) {
      loaded.push(await loadStep(step, () => stdout.write(`\n${marker}at:${stateAt}.${index}\n`)))
    }
    for (const [index, { name, file, enter }] of loaded.entries()) {
      enter()
      const found = await findingsOf(loaded.slice(index), (value) => validator.Check(value))
      checked.push(file)
      findings.push(...found.map((finding) => ({ ...finding, state, step: name, file })))
    }
  }
  // The guard does not say which step called: a step is data to data, so any call is one too many.
  const calls = [...new Set(effects)]
  stdout.write(`\n${marker}result:${JSON.stringify({ findings, calls, checked })}`)
}
