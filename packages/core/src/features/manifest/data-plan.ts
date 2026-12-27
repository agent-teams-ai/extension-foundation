import { canonicalJson } from "./canonical-json.ts"
import { compareSchemas } from "./compare-schemas.ts"
import type { Json, Manifest, ManifestState } from "./types.ts"

export interface DataProblem {
  readonly code: "steps-changed" | "shape-changed" | "value-changed" | "name-taken"
  readonly state: string
}
export interface DataPlan {
  readonly set: "same" | "copy"
  readonly steps: readonly { readonly state: string; readonly name: string; readonly oneWay?: true }[]
  readonly drops: readonly string[]
  readonly problems: readonly DataProblem[]
}
export interface StatePair { readonly before: ManifestState; readonly after: ManifestState }
export interface StateMapping {
  readonly pairs: readonly StatePair[]
  readonly added: readonly ManifestState[]
  readonly drops: readonly string[]
  readonly problems: readonly DataProblem[]
}
const persistent = (manifest: Manifest) => manifest.state.filter((state) => state.keep === "always").toSorted((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const equal = (a: Json | undefined, b: Json | undefined): boolean =>
  a === undefined || b === undefined ? a === b : canonicalJson(a) === canonicalJson(b)
const objectIdentity = (state: ManifestState): Json => state.object === undefined ? null
  : { type: state.object.type ?? null, id: state.object.id }

/** Establish all sources before checking values. Ambiguous sources are never picked by array order. */
export function stateMapping(before: Manifest, after: Manifest): StateMapping {
  const old = persistent(before)
  const pairs: StatePair[] = []
  const added: ManifestState[] = []
  const problems: DataProblem[] = []
  const candidates = persistent(after).map((state) => ({ state,
    sources: old.filter((source) => source.id === state.id || state.renamedFrom?.includes(source.id) === true),
  }))
  for (const { state, sources } of candidates) {
    const source = sources.at(0)
    if (sources.length > 1 || (source !== undefined && candidates.filter((row) => row.sources.includes(source)).length > 1)) {
      problems.push({ code: "name-taken", state: state.id })
    } else if (source === undefined) {
      added.push(state)
    } else {
      pairs.push({ before: source, after: state })
    }
  }
  const used = new Set(candidates.flatMap((row) => row.sources.map((source) => source.id)))
  return { pairs, added, drops: old.filter((state) => !used.has(state.id)).map((state) => state.id).toSorted(), problems }
}

const shapeEqual = (a: ManifestState, b: ManifestState): boolean =>
  a.for === b.for && equal(a.key, b.key) && equal(objectIdentity(a), objectIdentity(b))
const prefix = (a: ManifestState, b: ManifestState): boolean =>
  (a.steps ?? []).every((step, index) => step.name === b.steps?.at(index)?.name
    && step.oneWay === b.steps.at(index)?.oneWay)
const sameSchema = (a: ManifestState, b: ManifestState): boolean => {
  const sides = compareSchemas(a.value, b.value)
  return sides.input === "same" && sides.output === "same"
}

/** Complete equivalence of one mapped persistent state; it does not choose or reorder sources. */
const samePersistentState = (old: ManifestState, next: ManifestState): boolean =>
  old.id === next.id && shapeEqual(old, next) && sameSchema(old, next)
  && (old.steps?.length ?? 0) === (next.steps?.length ?? 0) && prefix(old, next)

/** One static decision shared by author diagnostics, Host review and migration. No code is loaded. */
export function dataPlan(before: Manifest, after: Manifest): DataPlan {
  const map = stateMapping(before, after)
  const problems = [...map.problems]
  const steps: DataPlan["steps"][number][] = []
  let same = map.added.length === 0 && map.drops.length === 0 && problems.length === 0
  for (const pair of map.pairs) {
    const { before: old, after: next } = pair
    const missing = (next.steps ?? []).slice(old.steps?.length ?? 0)
    if (!shapeEqual(old, next)) { problems.push({ code: "shape-changed", state: next.id }) }
    else if (!prefix(old, next)) { problems.push({ code: "steps-changed", state: next.id }) }
    else if (missing.length === 0 && compareSchemas(old.value, next.value).input === "breaking") {
      problems.push({ code: "value-changed", state: next.id })
    }
    for (const step of missing) { steps.push({ state: next.id, name: step.name, ...(step.oneWay ? { oneWay: true } : {}) }) }
    same = same && samePersistentState(old, next)
  }
  return { set: same ? "same" : "copy", steps, drops: map.drops,
    problems: problems.toSorted((a, b) => (a.state < b.state ? -1 : a.state > b.state ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0)) }
}
