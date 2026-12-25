import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Scope } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import type { Subject } from "../../../src/features/installations/contracts/subject.ts"
import type { PluginStates } from "../../../src/features/installations/contracts/plugin-states.ts"
import { installation, manifest, withFeature } from "./support.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"

const person = (id: string): Subject => ({ kind: "person", id })
const ref = (state = "acme/notes/count", subject = person("alice")) => ({
  key: { area: "team", plugin: "acme/notes" },
  state,
  subject,
})

const run = <A, E>(
  storage: PluginStorage,
  program: (states: PluginStates, installations: Installations) => Effect.Effect<A, E>,
) =>
  withFeature(storage, ({ installations, states }) =>
    Effect.andThen(
      Effect.orDie(installations.create(installation("acme/notes"), manifest)),
      program(states, installations),
    ),
  )

test("7: concurrent writes survive a foreign write without refusals", async () => {
  const inner = createMemoryStorage()
  let saves = 0
  const storage: PluginStorage = {
    ...inner,
    save: async (record) => {
      if (record.kind === "state" && ++saves === 3) {
        const current = await inner.read("state", record.key)
        await inner.save({ ...record, expected: current?.revision ?? "absent" })
      }
      return inner.save(record)
    },
  }
  await run(storage, (states) =>
    Effect.gen(function* () {
      assert.deepEqual(yield* states.read(ref()), { revision: 0, value: 0, activity: undefined })
      assert.equal((yield* Effect.promise(() => inner.list("state", { from: "a", to: "z" }))).length, 0)
      yield* Effect.all(
        Array.from({ length: 20 }, (_, n) => states.write(ref(), { value: n, activity: "a" })),
        { concurrency: "unbounded" },
      )
      assert.equal((yield* states.read(ref())).revision, 21)
    }),
  )
})

test("8: a value of a wrong type is refused and nothing changes", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      yield* states.write(ref(), { value: 1, activity: "a" })
      const refused = yield* Effect.flip(states.write(ref(), { value: "two", activity: "b" }))
      assert.equal(refused._tag, "InvalidValue")
      assert.equal((yield* states.read(ref())).revision, 1)
      const unknown = yield* Effect.flip(states.read(ref("acme/notes/missing")))
      assert.deepEqual(unknown._tag === "InvalidValue" && unknown.problems, ["unknown state"])
      const stale = yield* Effect.flip(states.write(ref(), { value: 2, activity: "b", expected: 0 }))
      assert.equal(stale._tag, "RevisionChanged")
    }),
  )
})

test("9: a throwing listener does not stop the others", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.scoped(
      Effect.gen(function* () {
        let calls = 0
        yield* states.watch(ref(), () => {
          throw new Error("listener")
        })
        const watched = yield* states.watch(ref(), () => {
          calls += 1
        })
        yield* states.write(ref(), { value: 5, activity: "a" })
        assert.equal(calls, 1)
        assert.equal(watched.read().value, 5)
      }),
    ),
  )
})

test("10: a listener removed during a notification is not called", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.scoped(
      Effect.gen(function* () {
        const later = yield* Scope.make()
        let calls = 0
        yield* states.watch(ref(), () => {
          Effect.runSync(Scope.close(later, Exit.void))
        })
        yield* Scope.provide(
          states.watch(ref(), () => {
            calls += 1
          }),
          later,
        )
        yield* states.write(ref(), { value: 1, activity: "a" })
        assert.equal(calls, 0)
      }),
    ),
  )
})

test("11: each person has a value of their own, an agent acting for a person shares it", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      yield* states.write(ref(), { value: 1, activity: "a" })
      yield* states.write(ref("acme/notes/count", person("bob")), { value: 2, activity: "a" })
      assert.equal((yield* states.read(ref())).value, 1)
      const agent: Subject = { kind: "agent", id: "helper", for: "bob" }
      assert.equal((yield* states.read(ref("acme/notes/count", agent))).value, 2)
      assert.equal((yield* states.read(ref("acme/notes/count", { kind: "agent", id: "bob" }))).value, 0)
    }),
  )
})

test("12: a session value lives only in the module", async () => {
  const storage = createMemoryStorage()
  await run(storage, (states) =>
    Effect.gen(function* () {
      yield* states.write(ref("acme/notes/session"), { value: 9, activity: "a" })
      assert.equal((yield* states.read(ref("acme/notes/session"))).value, 9)
    }),
  )
  await withFeature(storage, ({ states }) =>
    Effect.gen(function* () {
      assert.equal((yield* states.read(ref("acme/notes/session"))).value, 0)
      assert.equal((yield* Effect.promise(() => storage.list("state", { from: "a", to: "z" }))).length, 0)
    }),
  )
})

test("removeAll deletes the records of the plugin and notifies watchers with the initial value", async () => {
  const storage = createMemoryStorage()
  await run(storage, (states) =>
    Effect.scoped(
      Effect.gen(function* () {
        const seen: unknown[] = []
        const watched = yield* states.watch(ref(), () => {
          seen.push(1)
        })
        yield* states.write(ref(), { value: 3, activity: "a" })
        yield* states.write(ref("acme/notes/shared"), { value: 4, activity: "a" })
        yield* states.write(ref("acme/notes/session"), { value: 5, activity: "a" })
        yield* states.removeAll({ area: "team", plugin: "acme/notes" })
        assert.deepEqual(watched.read(), { revision: 0, value: 0, activity: undefined })
        assert.equal(seen.length, 2)
        assert.equal((yield* states.read(ref("acme/notes/session"))).value, 0)
        assert.equal((yield* Effect.promise(() => storage.list("state", { from: "a", to: "z" }))).length, 0)
      }),
    ),
  )
})

test("a value that was handed out cannot change what the module holds", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.scoped(
      Effect.gen(function* () {
        const draft = ref("acme/notes/draft")
        const watched = yield* states.watch(draft, () => {})
        const written = yield* states.write(draft, { value: [["a"]], activity: "a" })
        for (const value of [written.value, watched.read().value, (yield* states.read(draft)).value]) {
          assert.ok(Array.isArray(value) && Object.isFrozen(value) && Object.isFrozen(value[0]))
        }
        assert.ok(Object.isFrozen(watched.read()))
      }),
    ),
  )
})

test("equal digests in two areas keep their own manifests", async () => {
  await withFeature(createMemoryStorage(), ({ installations, states }) =>
    Effect.gen(function* () {
      const other = { ...manifest, state: manifest.state.map((state) => ({ ...state, initial: 7 })) }
      yield* Effect.orDie(installations.create(installation("acme/notes"), manifest))
      yield* Effect.orDie(installations.create(installation("acme/notes", "other"), other))
      assert.equal((yield* states.read(ref())).value, 0)
      const inOther = { ...ref(), key: { area: "other", plugin: "acme/notes" } }
      assert.equal((yield* states.read(inOther)).value, 7)
    }),
  )
})
