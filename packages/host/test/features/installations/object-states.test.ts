import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { PluginStates } from "../../../src/features/installations/contracts/plugin-states.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"

const ann = { kind: "person" as const, id: "ann" }
const thing = (id: string) => ({ type: "acme/thing", id: [id] })
const ref = (state: string, id: string, area = "team") => ({
  key: { area, plugin: "acme/notes" },
  state: `acme/notes/${state}`,
  subject: ann,
  itemKey: { id },
})
const unkeyed = (state: string) => ({ key: { area: "team", plugin: "acme/notes" }, state: `acme/notes/${state}`, subject: ann })
const other = (plugin: string, area: string, id: string) => ({ ...ref("tally", id, area), key: { area, plugin } })
type At = Parameters<PluginStates["read"]>[0]
const set = (states: PluginStates, at: At, value: number) =>
  states.write(at, { value, activity: "a1" })
const valueOf = (states: PluginStates, at: At) => Effect.map(states.read(at), (found) => found.value)

const withPlugins = <A, E>(
  storage: PluginStorage,
  program: (states: PluginStates) => Effect.Effect<A, E>,
) =>
  withFeature(storage, ({ installations, states }) =>
    Effect.gen(function* () {
      for (const area of ["team", "other"]) {
        yield* installations.create(installation("acme/notes", area), manifest)
      }
      yield* installations.create(installation("bob/notes"), { ...manifest, id: "bob/notes" })
      return yield* program(states)
    }),
  )

test("objectOf names the object of an object state only", async () => {
  await withPlugins(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      assert.deepEqual(yield* states.objectOf(ref("tally", "p1")), thing("p1"))
      assert.equal(yield* states.objectOf(unkeyed("count")), undefined)
      for (const id of [1.5, true, null, ["x"]]) {
        const bad = { ...ref("tally", "p1"), itemKey: { id } }
        const error = yield* Effect.flip(states.objectOf(bad))
        assert.equal(error._tag, "InvalidValue")
      }
    }),
  )
})

test("a removed object starts from the initial value, in its area only", async () => {
  await withPlugins(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      yield* set(states, ref("tally", "p1"), 7)
      yield* set(states, ref("tally", "p2"), 8)
      yield* set(states, ref("tally", "p1", "other"), 9)
      yield* set(states, other("bob/notes", "team", "p1"), 1)
      const seen: unknown[] = []
      const watched = yield* Effect.scoped(
        Effect.gen(function* () {
          const watch = yield* states.watch(ref("tally", "p1"), () => undefined)
          yield* states.moveObject("team", thing("p1"), undefined)
          seen.push(watch.read().value)
        }),
      )
      assert.equal(watched, undefined)
      assert.deepEqual(seen, [0])
      assert.equal(yield* valueOf(states, ref("tally", "p1")), 0)
      assert.equal(yield* valueOf(states, ref("tally", "p2")), 8)
      assert.equal(yield* valueOf(states, other("bob/notes", "team", "p1")), 0)
      assert.equal(yield* valueOf(states, ref("tally", "p1", "other")), 9)
    }),
  )
})

test("a state for a person or for everyone keeps its record whatever text its key holds", async () => {
  await withPlugins(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      const person = unkeyed("count")
      const shared = unkeyed("shared")
      yield* set(states, person, 3)
      yield* set(states, shared, 4)
      yield* states.moveObject("team", thing("p1"), undefined)
      assert.equal(yield* valueOf(states, person), 3)
      assert.equal(yield* valueOf(states, shared), 4)
    }),
  )
})

test("a renamed object moves once, even after storage failed between the two steps", async () => {
  const inner = createMemoryStorage()
  let failing = false
  const storage: PluginStorage = {
    ...inner,
    remove: async (kind, key, expected) => {
      if (failing && kind === "state") {
        failing = false
        throw new Error("storage is down")
      }
      return inner.remove(kind, key, expected)
    },
  }
  await withPlugins(storage, (states) =>
    Effect.gen(function* () {
      yield* set(states, ref("tally", "p1"), 7)
      failing = true
      const error = yield* Effect.flip(states.moveObject("team", thing("p1"), thing("p2")))
      assert.ok(error instanceof StorageFailed)
      yield* states.moveObject("team", thing("p1"), thing("p2"))
      assert.equal(yield* valueOf(states, ref("tally", "p2")), 7)
      assert.equal(yield* valueOf(states, ref("tally", "p1")), 0)
    }),
  )
})

test("an occupied object destination refuses without losing either record", async () => {
  await withPlugins(createMemoryStorage(), (states) =>
    Effect.gen(function* () {
      yield* set(states, ref("tally", "p1"), 7)
      yield* set(states, ref("tally", "p2"), 5)
      const failure = yield* Effect.flip(states.moveObject("team", thing("p1"), thing("p2")))
      assert.equal(failure._tag, "StorageFailed")
      assert.equal(yield* valueOf(states, ref("tally", "p2")), 5)
      assert.equal(yield* valueOf(states, ref("tally", "p1")), 7)
    }),
  )
})

test("session values and integer IDs move and go with their object", async () => {
  const session = {
    ...manifest,
    id: "cara/notes",
    state: [
      {
        id: "cara/notes/open",
        value: { type: "integer" },
        initial: 0,
        keep: "session" as const,
        for: "object" as const,
        allow: [],
        key: { type: "object", properties: { n: { type: "integer" } }, required: ["n"] },
        object: { type: "acme/thing", id: ["n"] },
      },
    ],
  }
  await withFeature(createMemoryStorage(), ({ installations, states }) =>
    Effect.gen(function* () {
      yield* installations.create(installation("cara/notes"), session)
      const at = (n: number) => ({ key: { area: "team", plugin: "cara/notes" }, state: "cara/notes/open", subject: ann, itemKey: { n } })
      assert.deepEqual(yield* states.objectOf(at(5)), thing("5"))
      yield* states.write(at(5), { value: 2, activity: "a1" })
      yield* states.moveObject("team", thing("5"), thing("6"))
      assert.equal((yield* states.read(at(6))).value, 2)
      assert.equal((yield* states.read(at(5))).value, 0)
      yield* states.moveObject("team", thing("6"), undefined)
      assert.equal((yield* states.read(at(6))).value, 0)
    }),
  )
})

test("data kept for a removed plugin does not survive the removal or rename of its object", async () => {
  await withFeature(createMemoryStorage(), ({ installations, states }) =>
    Effect.gen(function* () {
      const created = yield* installations.create(installation("acme/notes"), manifest)
      yield* set(states, ref("tally", "p1"), 7)
      yield* set(states, ref("tally", "p3"), 8)
      yield* installations.remove(created.key, created.revision)
      yield* states.moveObject("team", thing("p1"), undefined)
      yield* states.moveObject("team", thing("p3"), thing("p4"))
      yield* installations.create(installation("acme/notes"), manifest)
      for (const id of ["p1", "p3", "p4"]) {
        assert.equal(yield* valueOf(states, ref("tally", id)), 0)
      }
    }),
  )
})

test("a record of a state that stopped naming this object goes with the object", async () => {
  const storage = createMemoryStorage()
  const shared = { ...manifest, state: [{ id: "acme/notes/tally", value: { type: "integer" as const }, initial: 0, keep: "always" as const, for: "everyone" as const, allow: [] }] }
  await withFeature(storage, ({ installations, states }) =>
    Effect.gen(function* () {
      const created = yield* installations.create(installation("acme/notes"), manifest)
      yield* set(states, ref("tally", "p1"), 7)
      yield* installations.remove(created.key, created.revision)
      const changed = yield* installations.create({ ...installation("acme/notes"), digest: "sha256:changed" }, shared)
      yield* states.moveObject("team", thing("p1"), undefined)
      yield* installations.remove(changed.key, changed.revision)
      yield* installations.create(installation("acme/notes"), manifest)
      assert.equal(yield* valueOf(states, ref("tally", "p1")), 0)
    }),
  )
})

test("a plugin with a broken manifest does not stop the move of the others, and the failure is told", async () => {
  const backing = createMemoryStorageBacking()
  let inner = createMemoryStorage(backing)
  await withPlugins(inner, (states) =>
    Effect.gen(function* () {
      yield* set(states, ref("tally", "p1"), 7)
      yield* set(states, other("bob/notes", "team", "p1"), 8)
    }),
  )
  inner = createMemoryStorage(backing)
  const storage: PluginStorage = {
    ...inner,
    read: async (kind, key) => {
      const found = await inner.read(kind, key)
      return kind === "manifest" && key.includes("acme") && found !== undefined ? { ...found, value: {} } : found
    },
  }
  await withFeature(storage, ({ states }) =>
    Effect.gen(function* () {
      assert.ok((yield* Effect.flip(states.moveObject("team", thing("p1"), undefined))) instanceof StorageFailed)
    }),
  )
  inner = createMemoryStorage(backing)
  await withFeature(inner, ({ states }) =>
    Effect.gen(function* () {
      assert.equal(yield* valueOf(states, ref("tally", "p1")), 7)
      assert.equal(yield* valueOf(states, other("bob/notes", "team", "p1")), 0)
    }),
  )
})
