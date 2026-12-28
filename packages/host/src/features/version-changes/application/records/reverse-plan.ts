import { dataPlan, stateMapping } from "@extension-foundation/core"
import type { ManifestState } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Dependencies, ReverseChange, StateRecord } from "../ports/changes.ts"
import { rowId } from "./integrity.ts"
import { readRows } from "./read-rows.ts"
import type { Run } from "./run-steps.ts"

export interface ReverseState {
  readonly state: ManifestState
  readonly run: Run
  readonly rows: readonly { readonly current: StateRecord; readonly original?: StateRecord }[]
  readonly restored: boolean
}
/** Shared by preview eligibility and execution: an invalid lineage never becomes an edited row. */
export function reversePlan(deps: Dependencies, change: ReverseChange) {
  return Effect.gen(function* () {
    const plan = dataPlan(change.to.manifest, change.from.manifest)
    if (plan.problems.length > 0) {return yield* Effect.fail(deps.storageFailure({ code: "migration-reverse-plan-invalid", state: plan.problems.at(0)?.state }))}
    const mapping = stateMapping(change.to.manifest, change.from.manifest)
    const result: ReverseState[] = []
    for (const state of change.to.manifest.state.filter((entry) => entry.keep === "always")) {
      const pair = mapping.pairs.find((entry) => entry.before.id === state.id)
      const old = yield* readRows(deps, change.key, { ...change.to, set: change.before }, state)
      if (pair === undefined) {
        result.push({ state, run: { state, steps: [], digest: change.from.digest, direction: "down" },
          rows: old.map((current) => ({ current })), restored: true })
        continue
      }
      const current = yield* readRows(deps, change.key, change.from, pair.after)
      const originals = new Map(old.map((row) => [rowId(row), row]))
      const rows: { current: StateRecord; original?: StateRecord }[] = []
      for (const row of current) {
        const original = row.madeFrom === change.before ? originals.get(rowId(row)) : undefined
        if (row.madeFrom === change.before && original === undefined) {
          return yield* Effect.fail(deps.storageFailure({ code: "migration-lineage-invalid", state: state.id }))
        }
        rows.push({ current: row, ...(original === undefined ? {} : { original }) })
      }
      result.push({ state, run: { state: pair.after, digest: change.from.digest, direction: "down",
        steps: (pair.after.steps ?? []).slice(state.steps?.length ?? 0).toReversed() }, rows, restored: false })
    }
    return result
  })
}

export const oneWaySteps = (plan: readonly ReverseState[]): readonly { readonly state: string; readonly name: string }[] =>
  plan.flatMap((part) => part.restored || !part.rows.some((row) => row.original === undefined) ? []
    : part.run.steps.filter((step) => step.oneWay).map((step) => ({ state: part.state.id, name: step.name })))
