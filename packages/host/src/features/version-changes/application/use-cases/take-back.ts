import { olderValue } from "@extension-foundation/core"
import { Effect } from "effect"
import { MigrationFailed } from "../records/migration-failed.ts"
import type { Dependencies, ReverseChange, StateSetWriter } from "../ports/changes.ts"
import { oneWaySteps, reversePlan } from "../records/reverse-plan.ts"
import type { ReverseState } from "../records/reverse-plan.ts"
import { stepRunner, validate } from "../records/run-steps.ts"

type Runner = ReturnType<typeof stepRunner>
const copyState = (given: { readonly part: ReverseState; readonly runner: Runner; readonly writer: StateSetWriter; readonly from: string }) =>
  Effect.gen(function* () {
    const { part, runner, writer, from } = given
    if (!part.restored && part.rows.some((row) => row.original === undefined)) {yield* runner.prepare(part.run)}
    yield* Effect.forEach(part.rows, (row) => Effect.gen(function* () {
      let value = row.original === undefined ? row.current.value : row.original.value
      if (row.original === undefined && !part.restored) {
        const converted = yield* runner.execute(part.run, row.current)
        const projected = olderValue(part.state.value, converted)
        const last = part.run.steps.at(-1)?.name
        if (!projected.ok) {return yield* Effect.fail(new MigrationFailed({ state: part.state.id,
          ...(last === undefined ? {} : { step: last }), reason: "bad-value" }))}
        value = projected.value
      }
      value = yield* validate(part.state, value, part.run.steps.at(-1)?.name)
      yield* writer.write({ state: part.state.id, owner: row.current.owner, item: row.current.item,
        activity: row.current.activity, value, ...(part.restored ? {} : { madeFrom: from }) })
    }), { concurrency: 8, discard: true })
  })

/** Restore exact untouched rows, reverse only edits, and never enumerate deleted rows from the snapshot. */
export function takeBack(deps: Dependencies, change: ReverseChange) {
  return Effect.gen(function* () {
    if ([change.from.set, change.before].includes(change.to.set)) {return yield* Effect.fail(deps.storageFailure({ code: "migration-target-owned" }))}
    const plan = yield* reversePlan(deps, change)
    const blocked = oneWaySteps(plan).at(0)
    if (blocked !== undefined) {return yield* Effect.fail(new MigrationFailed({ state: blocked.state, step: blocked.name, reason: "one-way" }))}
    const runner = stepRunner(deps.files)
    yield* deps.sets.stage({ key: change.key, set: change.to.set, manifest: change.to.manifest, digest: change.to.digest }, (writer) =>
      Effect.gen(function* () {
        // Object removal can happen between preview/preflight and stage acquisition. Never reuse its old rows.
        const current = yield* reversePlan(deps, change)
        const nowBlocked = oneWaySteps(current).at(0)
        if (nowBlocked !== undefined) {return yield* Effect.fail(new MigrationFailed({ state: nowBlocked.state, step: nowBlocked.name, reason: "one-way" }))}
        yield* Effect.forEach(current, (part) => copyState({ part, runner, writer, from: change.from.set }), { discard: true })
      }))
  })
}
