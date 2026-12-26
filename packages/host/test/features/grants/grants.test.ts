import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { grant, key, withGrants } from "./support.ts"

const ids = (result: { readonly grants: readonly { readonly id: string }[] }) => result.grants.map(({ id }) => id).toSorted()

test("use: the first root and the same root again, not two roots", async () => {
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a", { lasts: "once", input: "d1" })])
      assert.equal(yield* grants.use(key, "a", "root-1"), true)
      assert.equal(yield* grants.use(key, "a", "root-1"), true)
      assert.equal(yield* grants.use(key, "unknown", "root-1"), false)
    }),
  )
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a", { lasts: "once", input: "d1" })])
      const answers = yield* Effect.all([grants.use(key, "a", "root-1"), grants.use(key, "a", "root-2")], { concurrency: 2 })
      assert.deepEqual(answers.toSorted(), [false, true])
    }),
  )
})

test("use removes a used grant of another root and refuses a lasting grant", async () => {
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a", { lasts: "once", input: "d1" }), grant("b")])
      assert.equal(yield* grants.use(key, "b", "root-1"), false)
      assert.equal(yield* grants.use(key, "a", "root-1"), true)
      assert.equal(yield* grants.use(key, "a", "root-2"), false)
      assert.deepEqual(ids(yield* grants.of(key)), ["b"])
    }),
  )
})

test("a session grant does not survive the module, a stored one does", async () => {
  const storage = createMemoryStorage()
  await withGrants(storage, (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("s", { lasts: "session" }), grant("k", { object: "every" })])
      assert.deepEqual(ids(yield* grants.of(key)), ["k", "s"])
    }),
  )
  await withGrants(storage, (grants) =>
    Effect.map(grants.of(key), (held) => assert.deepEqual(ids(held), ["k"])),
  )
})

test("the same id changes nothing, a new answer replaces the old, the limit is 2000", async () => {
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a", { answer: "no" })])
      yield* grants.add(key, [grant("a")])
      assert.equal((yield* grants.of(key)).grants[0]?.answer, "no")
      yield* grants.add(key, [grant("b")])
      assert.deepEqual(ids(yield* grants.of(key)), ["b"])
      const many = Array.from({ length: 2000 }, (_, index) => grant(`n${index}`, { target: `app/t${index}` }))
      const error = yield* Effect.flip(grants.add(key, many))
      assert.equal(error._tag, "InvalidValue")
      assert.deepEqual(ids(yield* grants.of(key)), ["b"])
    }),
  )
})

test("revoke, trust and removeAll", async () => {
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a"), grant("s", { lasts: "session", target: "app/other" })])
      yield* grants.trust(key, "person:alice", true)
      yield* grants.trust(key, "person:alice", true)
      assert.deepEqual((yield* grants.of(key)).trusted, ["person:alice"])
      yield* grants.revoke(key, ["a", "s"])
      assert.deepEqual(ids(yield* grants.of(key)), [])
      yield* grants.add(key, [grant("c", { lasts: "session" })])
      yield* grants.removeAll(key)
      const held = yield* grants.of(key)
      assert.deepEqual([held.grants, held.trusted], [[], []])
    }),
  )
})

test("moveObject renames or removes, in every plugin of the area, and repeating changes nothing", async () => {
  const other = { area: "team", plugin: "acme/other" }
  const from = { type: "app/project", id: ["x"] }
  const to = { type: "app/project", id: ["y"] }
  await withGrants(createMemoryStorage(), (grants) =>
    Effect.gen(function* () {
      yield* grants.add(key, [grant("a", { answer: "no" }), grant("e", { object: "every" })])
      yield* grants.add(other, [grant("s", { lasts: "session" })])
      yield* grants.moveObject("team", from, to)
      yield* grants.moveObject("team", from, to)
      for (const plugin of [key, other]) {
        const moved = (yield* grants.of(plugin)).grants.filter(({ object }) => object !== "every")
        assert.deepEqual(moved.map(({ object }) => object), [to])
      }
      yield* grants.moveObject("team", to, undefined)
      yield* grants.moveObject("team", to, undefined)
      assert.deepEqual(ids(yield* grants.of(key)), ["e"])
      assert.deepEqual(ids(yield* grants.of(other)), [])
    }),
  )
})

test("a corrupt record fails and is never read as no grants", async () => {
  const storage = createMemoryStorage()
  await storage.save({ kind: "grants", key: "team/acme%2Fnotes/", value: { grants: "?" }, expected: "absent" })
  await withGrants(storage, (grants) =>
    Effect.gen(function* () {
      assert.equal((yield* Effect.flip(grants.of(key)))._tag, "StorageFailed")
      assert.equal((yield* Effect.flip(grants.add(key, [grant("a")])))._tag, "StorageFailed")
    }),
  )
})
