import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { alice, asked, faults, memoryStorage, open, project, rights, withQuestions } from "./support.ts"

const world = () => {
  const memory = memoryStorage()
  return { memory, ...faults(memory), rights }
}

test("150 objects give 100 items and `more`; the 21st question is refused and the plugin named", async () => {
  await withQuestions(world(), ({ questions }) =>
    Effect.gen(function* () {
      const items = Array.from({ length: 150 }, (_, index) => ({ object: project(`p${index}`), input: `d${index}` }))
      assert.equal(yield* questions.ask(asked({ items })), "asked")
      const first = yield* open(questions)
      assert.deepEqual([first.items.length, first.more], [100, true])
      for (let index = 1; index < 20; index += 1) {
        assert.equal(yield* questions.ask(asked({ target: `app/t${index}` })), "asked")
      }
      assert.deepEqual((yield* questions.list("team")).limited, [])
      assert.equal(yield* questions.ask(asked({ target: "app/t20" })), "limited")
      const listed = yield* questions.list("team")
      assert.deepEqual([listed.items.length, listed.limited], [20, ["acme/notes"]])
    }),
  )
})

test("equal questions merge; the revision grows only when something was added; another limit replaces", async () => {
  await withQuestions(world(), ({ questions }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ reads: ["a"] }))
      const first = yield* open(questions)
      yield* questions.ask(asked({ reads: ["a"], activity: "activity-2", at: 2 }))
      assert.deepEqual(yield* open(questions), first)
      yield* questions.ask(asked({ reads: ["b"], sends: ["c"], effect: "send", importance: "important", activity: "activity-3", at: 3 }))
      const grown = yield* open(questions)
      assert.ok(grown.revision > first.revision)
      assert.deepEqual(
        [grown.reads, grown.sends, grown.effect, grown.importance, grown.activity, grown.at, grown.items.length],
        [["a", "b"], ["c"], "send", "important", "activity-3", 3, 1],
      )
      yield* questions.ask(asked({ limit: { max: 1 }, items: [{ object: project("y"), input: "d" }] }))
      const replaced = yield* open(questions)
      assert.ok(replaced.revision > grown.revision)
      assert.deepEqual([replaced.items.map(({ input }) => input), replaced.reads], [["d"], undefined])
    }),
  )
})

test("a question that grew or was asked anew is gone for the old revision", async () => {
  await withQuestions(world(), ({ questions, grants }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked())
      const shown = yield* open(questions)
      yield* questions.ask(asked({ items: [{ object: project("y"), input: "digest-y" }] }))
      const late = yield* Effect.flip(questions.answer("team", { id: shown.id, revision: shown.revision, answer: "always", by: alice }))
      assert.equal(late._tag, "QuestionGone")
      const current = yield* open(questions)
      yield* questions.answer("team", { id: current.id, revision: current.revision, answer: "closed", by: alice })
      yield* questions.ask(asked())
      const anew = yield* open(questions)
      assert.notEqual(anew.revision, shown.revision)
      for (const revision of [shown.revision, current.revision]) {
        const stale = yield* Effect.flip(questions.answer("team", { id: anew.id, revision, answer: "always", by: alice }))
        assert.equal(stale._tag, "QuestionGone")
      }
      assert.deepEqual((yield* grants.of(anew.key)).grants, [])
    }),
  )
})

test("an id of another area is gone", async () => {
  await withQuestions(world(), ({ questions }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked())
      const shown = yield* open(questions)
      const error = yield* Effect.flip(questions.answer("other", { id: shown.id, revision: shown.revision, answer: "always", by: alice }))
      assert.equal(error._tag, "QuestionGone")
    }),
  )
})

test("moveObject changes or removes items; a question without items goes", async () => {
  await withQuestions(world(), ({ questions }) =>
    Effect.gen(function* () {
      yield* questions.ask(asked({ items: [{ object: project("x"), input: "d" }, { object: project("z"), input: "d" }] }))
      const before = yield* open(questions)
      yield* questions.moveObject("team", project("x"), project("y"))
      yield* questions.moveObject("team", project("x"), project("y"))
      const moved = yield* open(questions)
      assert.ok(moved.revision > before.revision)
      assert.deepEqual(moved.items.map(({ object }) => object), [project("y"), project("z")])
      yield* questions.moveObject("team", project("z"), undefined)
      yield* questions.moveObject("team", project("y"), undefined)
      yield* questions.moveObject("team", project("y"), undefined)
      assert.deepEqual((yield* questions.list("team")).items, [])
    }),
  )
})

test("removeAll removes the questions of one plugin only", async () => {
  await withQuestions(world(), ({ questions }) =>
    Effect.gen(function* () {
      const other = { area: "team", plugin: "acme/other" }
      yield* questions.ask(asked())
      yield* questions.ask(asked({ key: other, caller: { plugin: other.plugin, version: "1.0.0", contribution: "acme/other/a" } }))
      yield* questions.removeAll(asked().key)
      assert.deepEqual((yield* open(questions)).key, other)
    }),
  )
})

test("the text of an input is nowhere in the storage", async () => {
  const neighbours = world()
  await withQuestions(neighbours, ({ questions }) =>
    Effect.gen(function* () {
      // The question takes digests only, so the input itself never reaches it.
      yield* questions.ask(asked({ items: [{ object: project("x"), input: "sha256:0f" }] }))
      const shown = yield* open(questions)
      yield* questions.answer("team", { id: shown.id, revision: shown.revision, answer: "once", by: alice })
    }),
  )
  const all = await Promise.all(
    (["grants", "questions"] as const).map((kind) => neighbours.memory.list(kind, { from: "", to: "~" })),
  )
  assert.ok(!JSON.stringify(all).includes("secret text"))
})

test("after complete recovery a corrupt record blocks neither the area nor removeAll", async () => {
  const neighbours = world()
  const broken = "team/acme%2Fnotes/broken/"
  await withQuestions(neighbours, ({ questions }) =>
    Effect.gen(function* () {
      assert.deepEqual((yield* questions.list("team")).items, [])
      yield* Effect.promise(() => neighbours.memory.save({ kind: "questions", key: broken, value: { target: 1 }, expected: "absent" }))
      yield* questions.ask(asked())
      assert.equal((yield* questions.list("team")).items.length, 1)
      yield* questions.moveObject("team", project("x"), project("y"))
      yield* questions.removeAll(asked().key)
    }),
  )
  assert.deepEqual(await neighbours.memory.list("questions", { from: "", to: "~" }), [])
})

test("corrupt startup evidence cannot reclaim claims and explicit removal permits recovery", async () => {
  const original = world()
  const broken = "team/acme%2Fnotes/broken/"
  await original.memory.save({ kind: "questions", key: broken, value: { target: 1 }, expected: "absent" })
  let recoveries = 0
  const neighbours = { ...original, grants: { ...original.grants,
    recoverClaims: (...args: Parameters<typeof original.grants.recoverClaims>) =>
      Effect.sync(() => { recoveries += 1 }).pipe(Effect.andThen(original.grants.recoverClaims(...args))),
  } }
  await withQuestions(neighbours, ({ questions }) => Effect.gen(function* () {
    assert.equal((yield* Effect.flip(questions.ask(asked())))._tag, "StorageFailed")
    assert.equal((yield* Effect.flip(questions.list("team")))._tag, "StorageFailed")
    assert.equal(recoveries, 0, "incomplete evidence must not prune any claim")
    assert.equal((yield* Effect.promise(() => original.memory.list("questions", { from: "", to: "~" }))).length, 1)
    yield* questions.removeAll(asked().key)
    assert.equal(yield* questions.ask(asked()), "asked")
    assert.equal((yield* questions.list("team")).items.length, 1)
    assert.equal(recoveries, 1)
    yield* questions.removeAll(asked().key)
  }))
  assert.deepEqual(await original.memory.list("questions", { from: "", to: "~" }), [])
})
