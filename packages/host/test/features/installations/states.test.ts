import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Fiber, Scope } from "effect"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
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
  const backing = createMemoryStorageBacking()
  let storage = createMemoryStorage(backing)
  await run(storage, (states) =>
    Effect.gen(function* () {
      yield* states.write(ref("acme/notes/session"), { value: 9, activity: "a" })
      assert.equal((yield* states.read(ref("acme/notes/session"))).value, 9)
    }),
  )
  storage = createMemoryStorage(backing)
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

test("a corrupted state record is reported and left as it is", async () => {
  const storage = createMemoryStorage()
  await run(storage, (states) =>
    Effect.gen(function* () {
      yield* states.write(ref(), { value: 1, activity: "a" })
      const [record] = yield* Effect.promise(() => storage.list("state", { from: "a", to: "z" }))
      assert.ok(record !== undefined)
      yield* Effect.promise(() => storage.save({ kind: "state", key: record.key, value: 5, expected: 1 }))
      assert.equal((yield* Effect.flip(states.read(ref())))._tag, "StateCorrupt")
      assert.equal((yield* Effect.flip(states.write(ref(), { value: 2, activity: "a" })))._tag, "InvalidValue")
      assert.equal((yield* Effect.promise(() => storage.read("state", record.key)))?.value, 5)
    }),
  )
})

test("a watcher is not called when the save fails", async () => {
  const inner = createMemoryStorage()
  const storage: PluginStorage = {
    ...inner,
    save: async (record) => {
      if (record.kind === "state") {
        throw new Error("disk")
      }
      return inner.save(record)
    },
  }
  await run(storage, (states) =>
    Effect.scoped(
      Effect.gen(function* () {
        let calls = 0
        yield* states.watch(ref(), () => {
          calls += 1
        })
        assert.equal((yield* Effect.flip(states.write(ref(), { value: 1, activity: "a" })))._tag, "StorageFailed")
        assert.equal(calls, 0)
      }),
    ),
  )
})

test("removeAll leaves a neighbour plugin and another area alone", async () => {
  const storage = createMemoryStorage()
  await run(storage, (states, installations) =>
    Effect.gen(function* () {
      yield* Effect.orDie(installations.create(installation("acme/notes-extra"), manifest))
      yield* Effect.orDie(installations.create(installation("acme/notes", "other"), manifest))
      const kept = [
        { ...ref(), key: { area: "team", plugin: "acme/notes-extra" } },
        { ...ref(), key: { area: "other", plugin: "acme/notes" } },
      ]
      for (const target of [ref(), ...kept]) {
        yield* states.write(target, { value: 1, activity: "a" })
      }
      yield* states.removeAll(ref().key)
      assert.equal((yield* states.read(ref())).value, 0)
      for (const target of kept) {
        assert.equal((yield* states.read(target)).value, 1)
      }
    }),
  )
})

test("a state of an object is kept by the fields of its key, and a value over 1 MB is refused", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      const tally = (id: string, user = "alice") => ({
        ...ref("acme/notes/tally", person(user)),
        itemKey: { id },
      })
      yield* states.write(tally("one"), { value: 4, activity: "a" })
      assert.equal((yield* states.read(tally("one", "bob"))).value, 4)
      assert.equal((yield* states.read(tally("two"))).value, 0)
      const missing = yield* Effect.flip(states.read({ ...tally("one"), itemKey: {} }))
      assert.equal(missing._tag, "InvalidValue")
      const keyed = yield* Effect.flip(states.read({ ...ref(), itemKey: "x" }))
      assert.equal(keyed._tag, "InvalidValue")
      const text = ref("acme/notes/text")
      yield* states.write(text, { value: "x".repeat(1_048_574), activity: "a" })
      const large = yield* Effect.flip(states.write(text, { value: "x".repeat(1_048_575), activity: "a" }))
      assert.deepEqual(large._tag === "InvalidValue" && large.problems, ["too large"])
    }),
  )
})

// Storage whose first state save waits until it is released.
const held = () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const reads = { installation: 0 }
  let first = true
  const storage: PluginStorage = {
    ...inner,
    read: async (kind, key) => {
      if (kind === "installation") {
        reads.installation += 1
      }
      return inner.read(kind, key)
    },
    save: async (record) => {
      if (record.kind === "state" && first) {
        first = false
        entered.resolve()
        await release.promise
      }
      return inner.save(record)
    },
  }
  return { inner, storage, reads, entered: entered.promise, release: () => release.resolve() }
}

test("a write that hangs on one key does not hold another key", async () => {
  const gate = held()
  await run(gate.storage, (states) =>
    Effect.gen(function* () {
      const stuck = yield* Effect.forkChild(states.write(ref(), { value: 1, activity: "a" }))
      yield* Effect.promise(() => gate.entered)
      yield* states.write(ref("acme/notes/count", person("bob")), { value: 2, activity: "a" })
      gate.release()
      assert.equal((yield* Fiber.join(stuck)).value, 1)
    }),
  )
})

test("a write that waited while the plugin was removed is refused", async () => {
  const gate = held()
  await run(gate.storage, (states, installations) =>
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(states.write(ref(), { value: 1, activity: "a" }))
      yield* Effect.promise(() => gate.entered)
      const before = gate.reads.installation
      const late = yield* Effect.forkChild(Effect.flip(states.write(ref(), { value: 2, activity: "a" })))
      while (gate.reads.installation === before) {
        yield* Effect.yieldNow
      }
      const removing = yield* Effect.forkChild(Effect.orDie(installations.remove(ref().key, 1)), { startImmediately: true })
      yield* Effect.yieldNow
      gate.release()
      yield* Fiber.join(first)
      yield* Fiber.join(removing)
      assert.equal((yield* Fiber.join(late))._tag, "InvalidValue")
      assert.equal((yield* Effect.promise(() => gate.inner.list("state", { from: "a", to: "z" }))).length, 1)
    }),
  )
})

test("a value is read once: a getter or toJSON cannot store another value than the one checked", async () => {
  const storage = createMemoryStorage()
  await run(storage, (states) =>
    Effect.gen(function* () {
      const shape = ref("acme/notes/shape")
      let reads = 0
      const written = yield* states.write(shape, {
        value: {
          get n() {
            reads += 1
            return reads === 1 ? 1 : "two"
          },
        },
        activity: "a",
      })
      assert.equal(reads, 1)
      assert.deepEqual(written.value, { n: 1 })
      assert.deepEqual((yield* states.read(shape)).value, { n: 1 })

      const toJSON = () => ({ n: "two" })
      const hidden = Object.defineProperty({ n: 2 }, "toJSON", { value: toJSON, enumerable: false })
      yield* states.write(shape, { value: hidden, activity: "a" })
      assert.deepEqual((yield* states.read(shape)).value, { n: 2 })
      const shown = Object.defineProperty({ n: 3 }, "toJSON", { value: toJSON, enumerable: true })
      const refused = yield* Effect.flip(states.write(shape, { value: shown, activity: "a" }))
      assert.equal(refused._tag, "InvalidValue")
      assert.deepEqual((yield* states.read(shape)).value, { n: 2 })
    }),
  )
})

test("an item key is read once", async () => {
  await run(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      const tally = ref("acme/notes/tally")
      let reads = 0
      const itemKey = {
        get id() {
          reads += 1
          return reads === 1 ? "one" : "two"
        },
      }
      yield* states.write({ ...tally, itemKey }, { value: 5, activity: "a" })
      assert.equal(reads, 1)
      assert.equal((yield* states.read({ ...tally, itemKey: { id: "one" } })).value, 5)
    }),
  )
})

test("caller interruption retains an admitted state save until actual settlement", async () => {
  const gate = held()
  await run(gate.storage, (states, installations) => Effect.gen(function* () {
    const source = (yield* installations.get(ref().key))!
    yield* installations.create(installation("bob/notes"), { ...manifest, id: "bob/notes" })
    const saving = yield* Effect.forkChild(states.write(ref(), { value: 1, activity: "a" }))
    yield* Effect.promise(() => gate.entered)
    const interrupting = yield* Effect.forkChild(Fiber.interrupt(saving), { startImmediately: true })
    const removing = yield* Effect.forkChild(installations.remove(source.key, source.revision), { startImmediately: true })
    const neighbour = { ...ref(), key: { area: "team", plugin: "bob/notes" } }
    yield* states.write(neighbour, { value: 8, activity: "unrelated" })
    assert.equal((yield* installations.get(source.key))?.installationId, source.installationId)
    assert.equal((yield* states.read(neighbour)).value, 8)
    gate.release()
    yield* Fiber.join(interrupting)
    yield* Fiber.join(removing)
    assert.equal(yield* installations.get(source.key), undefined)
  }))
})
