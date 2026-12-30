import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { Answer } from "../../../src/features/questions/contracts/questions.ts"
import { alice, asked, faults, key, memoryStorage, open, project, rights, withQuestions } from "./support.ts"

const world = () => ({ ...faults(memoryStorage()), rights })
const boss = { kind: "person" as const, id: "boss" }

test("two answers for one revision: one succeeds, the other is gone, one grant", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked())
      const shown = yield* open(questions)
      const give = (answer: Answer) =>
        Effect.result(questions.answer("team", { id: shown.id, revision: shown.revision, answer, by: alice }))
      const both = yield* Effect.all([give("always"), give("no")], { concurrency: 2 })
      const failed = both.filter((result) => result._tag === "Failure")
      assert.equal(failed.length, 1)
      assert.equal(failed[0]?.failure._tag, "QuestionGone")
      assert.equal((yield* grants.of(key)).grants.length, 1)
    }),
  )
})

test("after a failure at each step a new module finishes the answer once", async () => {
  // Writes of one answer: claim, decision line, grant, removal of the question.
  for (const done of [0, 1, 2, 3]) {
    const neighbours = world()
    await withQuestions(neighbours, ({ questions }) =>
      Effect.gen(function* () {
        yield* questions.ask(asked())
        const shown = yield* open(questions)
        neighbours.failAfter(done)
        const error = yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: alice }))
        assert.equal(error._tag, "StorageFailed", `after ${done} writes`)
      }),
    )
    neighbours.heal()
    await withQuestions(neighbours, ({ questions, grants }) =>
      Effect.gen(function* () {
        const left = (yield* questions.list("team")).items.length
        const held = (yield* grants.of(key)).grants.length
        assert.deepEqual([left, held, neighbours.lines.size], done === 0 ? [1, 0, 0] : [0, 1, 1], `after ${done} writes`)
      }),
    )
  }
})

test("who may answer: a person, for themselves; managers for others and for everyone", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked())
      const shown = yield* open(questions)
      const given = { id: shown.id, revision: shown.revision, answer: "always" as const }
      const refused = [
        { by: { kind: "agent" as const, id: "bot", for: "alice" } },
        { by: { kind: "service" as const, id: "svc" } },
        { by: { kind: "person" as const, id: "bob" } },
        { by: alice, everyone: true as const },
        { by: boss, everyone: true as const, answer: "once" as const },
      ]
      for (const attempt of refused) {
        const error = yield* Effect.flip(questions.answer("team", { ...given, ...attempt }))
        assert.equal(error._tag, "InvalidValue", JSON.stringify(attempt))
      }
      assert.deepEqual((yield* grants.of(key)).grants, [])
      yield* questions.answer("team", { ...given, by: boss, everyone: true })
      const held = (yield* grants.of(key)).grants
      assert.deepEqual(held.map((grant) => [grant.for, grant.answer, grant.lasts, grant.by.id]), [["everyone", "yes", "always", "boss"]])
    }),
  )
})

test("the grants of an answer", async () => {
  const items = [
    { object: project("x"), input: "d1" },
    { object: project("x"), input: "d2" },
    { object: project("y"), input: "d3" },
  ]
  const answered = async (answer: Answer, object?: "every") =>
    withQuestions(world(), ({ questions, grants }) =>
      Effect.gen(function* () {
        yield* questions.ask(asked({ items, limit: { max: 1 }, reads: ["r"], sends: ["s"] }))
        const shown = yield* open(questions)
        yield* questions.answer("team", { id: shown.id, revision: shown.revision, answer, by: alice, ...(object && { object }) })
        assert.deepEqual((yield* questions.list("team")).items, [])
        return (yield* grants.of(key)).grants
      }),
    )
  const once = await answered("once")
  assert.deepEqual(once.map((grant) => [grant.object, grant.input, grant.lasts, grant.for]), [
    [project("x"), "d1", "once", "person:alice"],
    [project("x"), "d2", "once", "person:alice"],
    [project("y"), "d3", "once", "person:alice"],
  ])
  assert.equal(new Set(once.map(({ id }) => id)).size, 3)
  const no = await answered("no")
  assert.deepEqual(no.map((grant) => [grant.object, grant.answer, grant.lasts, grant.input]), [
    [project("x"), "no", "always", undefined],
    [project("y"), "no", "always", undefined],
  ])
  const every = await answered("session", "every")
  assert.deepEqual(every.map((grant) => [grant.object, grant.lasts, grant.limit, grant.reads, grant.sends]), [
    ["every", "session", { max: 1 }, ["r"], ["s"]],
  ])
})

test("closed removes the question without a grant and the next call asks again", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked())
      const shown = yield* open(questions)
      yield* questions.answer("team", { id: shown.id, revision: shown.revision, answer: "closed", by: alice })
      assert.deepEqual((yield* questions.list("team")).items, [])
      assert.deepEqual((yield* grants.of(key)).grants, [])
      assert.equal(yield* questions.ask(asked()), "asked")
      assert.equal((yield* questions.list("team")).items.length, 1)
    }),
  )
})

test("a question for managers is answered by a manager and grants everyone", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ for: "managers" }))
      const shown = yield* open(questions)
      const given = { id: shown.id, revision: shown.revision, answer: "always" as const }
      assert.equal((yield* Effect.flip(questions.answer("team", { ...given, by: alice })))._tag, "InvalidValue")
      assert.equal(shown.canAnswerOnce, false)
      assert.equal((yield* Effect.flip(questions.answer("team", { ...given, by: boss })))._tag, "InvalidValue")
      yield* questions.answer("team", { ...given, by: boss, everyone: true })
      assert.deepEqual((yield* grants.of(key)).grants.map((grant) => grant.for), ["everyone"])
    }),
  )
})

test("a failing or silent rights port refuses", async () => {
  const down = { ...rights, may: async () => Promise.reject(new Error("down")) }
  await withQuestions({ ...world(), rights: down }, ({ questions }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ for: "managers" }))
      const shown = yield* open(questions)
      const error = yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: boss, everyone: true }))
      assert.equal(error._tag, "InvalidValue")
    }),
  )
})

test("consent to take part stays marked so", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ takesPart: true }))
      const shown = yield* open(questions)
      yield* questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: alice })
      assert.deepEqual((yield* grants.of(key)).grants.map((grant) => grant.takesPart), [true])
    }),
  )
})

test("once is refused for a question of managers: its grants would be for everyone", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ for: "managers" }))
      const shown = yield* open(questions)
      const error = yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "once", by: boss, everyone: true }))
      assert.equal(error._tag, "InvalidValue")
      assert.deepEqual((yield* grants.of(key)).grants, [])
      assert.equal((yield* questions.list("team")).items.length, 1)
    }),
  )
})

test("one item without its input takes once from the whole question, and session grants every item", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ items: [{ object: project("x"), input: "d1" }] }))
      yield* questions.ask(asked({ items: [{ object: project("y") }] }))
      const shown = yield* open(questions)
      const given = { id: shown.id, revision: shown.revision, by: alice }
      const error = yield* Effect.flip(questions.answer("team", { ...given, answer: "once" }))
      assert.equal(error._tag, "InvalidValue")
      assert.deepEqual((yield* grants.of(key)).grants, [])
      yield* questions.answer("team", { ...given, answer: "session" })
      const held = (yield* grants.of(key)).grants
      assert.deepEqual(held.map((grant) => [grant.object, grant.lasts]), [[project("x"), "session"], [project("y"), "session"]])
    }),
  )
})

test("a truncated question neither offers nor accepts one-time consent", async () => {
  const neighbours = world()
  await withQuestions(neighbours, ({ questions, grants }) =>
    Effect.gen(function* () {
      const items = Array.from({ length: 101 }, (_, at) => ({ object: project("x"), input: String(at) }))
      yield* questions.ask(asked({ items }))
      const shown = yield* open(questions)
      assert.equal(shown.more, true)
      assert.equal(shown.canAnswerOnce, false)
      const reply = { id: shown.id, revision: shown.revision, by: alice, answer: "once" as const }
      assert.equal((yield* Effect.flip(questions.answer("team", reply)))._tag, "InvalidValue")
      assert.deepEqual(yield* open(questions), shown)
      assert.equal(neighbours.lines.size, 0)
      assert.deepEqual((yield* grants.of(key)).grants, [])
    }),
  )
})

test("a persisted claim notifies even when the later audit fails; a failed claim does not", async () => {
  const neighbours = world()
  await withQuestions(neighbours, ({ questions }) => Effect.scoped(Effect.gen(function* () {
    yield* questions.ask(asked())
    const shown = yield* open(questions)
    let changes = 0
    yield* questions.changes("team", () => { changes += 1 })
    neighbours.failAfter(0)
    assert.equal((yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: alice })))._tag, "StorageFailed")
    assert.equal(changes, 0)
    neighbours.failAfter(1)
    assert.equal((yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: alice })))._tag, "StorageFailed")
    assert.equal(changes, 1, "the stored claim remains observable after the failed audit")
  })))
})
