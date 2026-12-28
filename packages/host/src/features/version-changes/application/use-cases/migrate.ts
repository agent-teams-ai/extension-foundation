import { dataPlan, stateMapping } from "@extension-foundation/core"
import type { Json, ManifestState, StatePair } from "@extension-foundation/core"
import { Effect } from "effect"
import { MigrationFailed } from "../records/migration-failed.ts"
import type { Change, Dependencies, StateRecord, StateSetWriter } from "../ports/changes.ts"
import { rowId } from "../records/integrity.ts"
import { readRows } from "../records/read-rows.ts"
import { stepRunner, validate } from "../records/run-steps.ts"
import type { Run } from "../records/run-steps.ts"

type Runner = ReturnType<typeof stepRunner>
interface Copy {
  readonly state: ManifestState; readonly source: ManifestState | undefined; readonly later: StatePair | undefined
  readonly change: Change; readonly deps: Dependencies; readonly runner: Runner; readonly writer: StateSetWriter
}
const runOf = (state: ManifestState, source: ManifestState | undefined, digest: string): Run => ({
  state, digest, direction: "up", steps: (state.steps ?? []).slice(source?.steps?.length ?? 0),
})
const write = (copy: Copy, row: StateRecord, value: Json, run: Run) => Effect.gen(function* () {
  const checked = yield* validate(copy.state, value, run.steps.at(-1)?.name)
  yield* copy.writer.write({ state: copy.state.id, owner: row.owner, item: row.item, activity: row.activity,
    value: checked, madeFrom: copy.change.from.set })
})
function copyState(copy: Copy) {
  return Effect.gen(function* () {
    const { deps, change, source, later, runner, state } = copy
    const from = source === undefined ? [] : yield* readRows(deps, change.key, change.from, source)
    const retained = later === undefined || change.later === undefined ? []
      : yield* readRows(deps, change.key, change.later, later.before)
    const retainedById = new Map(retained.map((row) => [rowId(row), row]))
    const normalRun = runOf(state, source, change.to.digest)
    const laterRun = runOf(state, later?.before, change.to.digest)
    // A state absent in the current inventory can be restored only from the explicit compatible branch.
    const rows = source === undefined ? retained : from
    if (rows.length === 0) {return}
    if (source !== undefined && rows.some((row) => later === undefined || row.madeFrom !== change.later?.set)) {yield* runner.prepare(normalRun)}
    if (later !== undefined && rows.some((row) => source === undefined || row.madeFrom === change.later?.set)) {yield* runner.prepare(laterRun)}
    yield* Effect.forEach(rows, (row) => Effect.gen(function* () {
      const useLater = later !== undefined && (source === undefined || row.madeFrom === change.later?.set)
      const kept = useLater ? retainedById.get(rowId(row)) : undefined
      if (useLater && kept === undefined) {return yield* Effect.fail(deps.storageFailure({ code: "migration-lineage-invalid", state: state.id }))}
      const input = kept ?? row
      const run = useLater ? laterRun : normalRun
      const value = yield* runner.execute(run, input)
      yield* write(copy, row, value, run)
    }), { concurrency: 8, discard: true })
  })
}

/** Does not select a version or collect source sets. Publication and writer drain belong to I7/D2. */
export function migrate(deps: Dependencies, change: Change) {
  return Effect.gen(function* () {
    if ([change.from.set, change.later?.set].includes(change.to.set)) {
      return yield* Effect.fail(deps.storageFailure({ code: "migration-target-owned" }))
    }
    const plan = dataPlan(change.from.manifest, change.to.manifest)
    const problem = plan.problems.at(0)
    if (problem !== undefined) {return yield* Effect.fail(new MigrationFailed({ state: problem.state, reason: "bad-value" }))}
    const mapping = stateMapping(change.from.manifest, change.to.manifest)
    const retained = change.later === undefined ? undefined : stateMapping(change.later.manifest, change.to.manifest)
    const retainedPlan = change.later === undefined ? undefined : dataPlan(change.later.manifest, change.to.manifest)
    const runner = stepRunner(deps.files)
    yield* deps.sets.stage({ key: change.key, set: change.to.set, manifest: change.to.manifest, digest: change.to.digest }, (writer) =>
      Effect.forEach(change.to.manifest.state.filter((state) => state.keep === "always"), (state) => copyState({
        state, source: mapping.pairs.find((pair) => pair.after.id === state.id)?.before,
        later: retainedPlan?.problems.some((issue) => issue.state === state.id) === true ? undefined : retained?.pairs.find((pair) => pair.after.id === state.id),
        change, deps, runner, writer,
      }), { discard: true }))
  })
}
