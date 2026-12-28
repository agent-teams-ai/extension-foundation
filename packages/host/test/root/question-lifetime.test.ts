import assert from "node:assert/strict"
import test from "node:test"
import { withActualQuestions } from "./question-lifetime-support.ts"
import { Deferred, Effect, Fiber } from "effect"
import { alice, asked, faults, key, memoryStorage, open, rights } from "../features/questions/support.ts"

test("an interrupted answer cannot retire a claim ahead of its actual late grant writer", async () => {
  const base = memoryStorage()
  const entered = Deferred.makeUnsafe<void>()
  const release = Deferred.makeUnsafe<void>()
  let delayed = true
  const storage = { ...base, save: async (record: Parameters<typeof base.save>[0]) => {
    if (record.kind === "grants" && delayed) {
      delayed = false
      await Effect.runPromise(Deferred.succeed(entered, undefined))
      await Effect.runPromise(Deferred.await(release))
    }
    return base.save(record)
  } }
  await withActualQuestions({ ...faults(storage), rights }, ({ questions, grants }) => Effect.gen(function* () {
    yield* questions.ask(asked())
    const shown = yield* open(questions)
    const answer = yield* Effect.forkChild(questions.answer(key.area, { id: shown.id, revision: shown.revision, answer: "always", by: alice }))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(answer)
    let finished = false
    const retry = yield* Effect.forkChild(questions.list(key.area).pipe(Effect.tap(() => Effect.sync(() => { finished = true }))))
    yield* Effect.yieldNow
    assert.equal(finished, false)
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual((yield* Fiber.join(retry)).items, [])
    const ids = (yield* grants.of(key)).grants.map(({ id }) => id)
    assert.equal(ids.length, 1)
    yield* grants.revoke(key, ids)
    assert.deepEqual((yield* questions.list(key.area)).items, [])
    assert.deepEqual((yield* grants.of(key)).grants, [])
  }))
})

test("a lost applied-marker reply and a revoke never repeat the completed grant addition", async () => {
  const base = memoryStorage()
  let lost = false
  const storage = { ...base, save: async (record: Parameters<typeof base.save>[0]) => {
    const result = await base.save(record)
    const value = record.value
    if (!lost && result.saved && record.kind === "questions" && typeof value === "object" && value !== null && !Array.isArray(value) && "applied" in value && value.applied === true) {
      lost = true
      throw new Error("applied marker acknowledgement lost")
    }
    return result
  } }
  await withActualQuestions({ ...faults(storage), rights }, ({ questions, grants }) => Effect.gen(function* () {
    yield* questions.ask(asked())
    const shown = yield* open(questions)
    const failure = yield* Effect.flip(questions.answer(key.area, { id: shown.id, revision: shown.revision, answer: "always", by: alice }))
    assert.equal(failure._tag, "StorageFailed")
    const ids = (yield* grants.of(key)).grants.map(({ id }) => id)
    assert.equal(ids.length, 1)
    yield* grants.revoke(key, ids)
    assert.deepEqual((yield* questions.list(key.area)).items, [])
    assert.deepEqual((yield* grants.of(key)).grants, [])
  }))
})
