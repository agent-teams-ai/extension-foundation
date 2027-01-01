import assert from "node:assert/strict"
import test from "node:test"
import { defineStep } from "@extension-foundation/core"
import { Deferred, Effect, Fiber } from "effect"
import { createVersionPreparation } from "../../../src/features/commands/composition/version-preparation.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { NewerVersions } from "../../../src/features/newer-versions/contracts/newer-versions.ts"
import { data, key, row, state, step, withChanges, world } from "../version-changes/support.ts"

const hints: NewerVersions = { find: () => Effect.succeed({ items: [], failed: [] }) }

test("actual migration owns one stage and returns completed evidence only after its writer finishes", async () => {
  const given = world()
  given.store("A", [row(0)])
  given.modules.set("B/steps/increment.js", { default: defineStep<number, number>({ up: (n) => n + 1, down: (n) => n - 1, examples: [0] }) })
  await withChanges(given, (changes) => Effect.gen(function* () {
    const preparation = createVersionPreparation({ versionChanges: changes, stateSets: given.storage, newerVersions: hints })
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const completed: string[] = []
    given.seen.beforeWrite = () => Effect.gen(function* () { yield* Deferred.succeed(entered, undefined); yield* Deferred.await(release) })
    const running = yield* Effect.forkChild(preparation.prepare({ kind: "migrate", key,
      from: data("A", state()), to: data("B", state({ steps: [step("increment")] })), keep: ["A"],
    }).pipe(Effect.tap((result) => Effect.sync(() => { completed.push(result.set) }))), { startImmediately: true })
    yield* Deferred.await(entered)
    assert.equal(given.seen.stages, 1)
    assert.deepEqual(completed, [])
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual(yield* Fiber.join(running), { status: "staged", set: "B", digest: "B" })
    assert.deepEqual(given.records("B"), [row(0, 1, { madeFrom: "A" })])
    assert.deepEqual(completed, ["B"])
    // A claimed/occupied target is not completed evidence for a repeated invocation.
    const failed = yield* Effect.flip(preparation.prepare({ kind: "fresh", key, to: data("B", state()) }))
    assert.equal(failed._tag, "StorageFailed")
    assert.deepEqual(completed, ["B"])
  }))
})

test("failed staging never returns completed evidence, and a hint never stages anything", async () => {
  const given = world()
  given.seen.beforeStage = () => Effect.fail(new StorageFailed({ cause: { code: "stage-already-claimed" } }))
  await withChanges(given, (changes) => Effect.gen(function* () {
    const preparation = createVersionPreparation({ versionChanges: changes, stateSets: given.storage, newerVersions: hints })
    const failure = yield* Effect.flip(preparation.prepare({ kind: "fresh", key, to: data("B", state()) }))
    assert.equal(failure._tag, "StorageFailed")
    assert.deepEqual(yield* preparation.newer([]), { items: [], failed: [] })
    assert.equal(given.seen.stages, 0)
    assert.equal(given.seen.writes, 0)
  }))
})

test("the immutable preview forces copying for a retained branch and names lost states", async () => {
  const given = world()
  await withChanges(given, (changes) => Effect.sync(() => {
    const preparation = createVersionPreparation({ versionChanges: changes, stateSets: given.storage, newerVersions: hints })
    const input = { from: data("A", state()), to: data("B", state()), later: data("L", state(), state({ id: "acme/board/later-only" })) }
    const planned = preparation.plan(input)
    assert.deepEqual(planned, { set: "copy", steps: [], drops: ["acme/board/later-only"], problems: [] })
    assert.ok(Object.isFrozen(planned)); assert.ok(Object.isFrozen(planned.drops)); assert.ok(Object.isFrozen(planned.problems))
    assert.equal(Reflect.set(planned.drops, "0", "changed"), false)
    assert.deepEqual(planned.drops, ["acme/board/later-only"])
  }))
})
