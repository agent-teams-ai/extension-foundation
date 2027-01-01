import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { stateRecordKey } from "../../../src/features/installations/domain/record-key.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
const ref = { key, state: "acme/notes/count", subject: { kind: "person" as const, id: "alice" } }
const record = { owner: "person:alice", item: "" }

test("only proven malformed persisted state under the live bound owner emits StateCorrupt", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, states }) => Effect.gen(function* () {
    const current = yield* installations.create(installation(key.plugin), manifest)
    const bound = (yield* states.resolve(ref)).ref
    yield* states.write(bound, { value: 7, activity: "valid" })
    assert.equal((yield* states.read(bound)).value, 7)
    const at = stateRecordKey(key, current.data, ref.state, record)
    const raw = (yield* Effect.promise(() => storage.read("state", at)))!
    yield* Effect.promise(() => storage.save({ kind: "state", key: at, expected: raw.revision, value: {} }))
    const corrupt = yield* Effect.flip(states.read(bound))
    assert.ok(corrupt._tag === "StateCorrupt")
    assert.equal(corrupt.target, ref.state)
    assert.deepEqual(Object.keys(corrupt).filter(field => field !== "_tag").sort(), ["target"])
    assert.equal((yield* Effect.flip(states.read({ ...bound, state: "not-declared" })))._tag, "InvalidValue")
    assert.equal((yield* Effect.flip(states.write(bound, { value: 8, activity: "unchanged-write-protocol" })))._tag, "InvalidValue")
  }))
})

test("a corrupt old snapshot cannot blame its replacement owner and never blocks removal behind shared custody", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let armed = false
  const storage = { ...inner, read: async (...args: Parameters<typeof inner.read>) => {
    const stored = await inner.read(...args)
    if (armed && args[0] === "state") { armed = false; entered.resolve(); await release.promise }
    return stored
  } }
  await withFeature(storage, ({ installations, states }) => Effect.gen(function* () {
    const old = yield* installations.create(installation(key.plugin), manifest)
    const bound = (yield* states.resolve(ref)).ref
    yield* states.write(bound, { value: 7, activity: "old" })
    const at = stateRecordKey(key, old.data, ref.state, record)
    const raw = (yield* Effect.promise(() => inner.read("state", at)))!
    yield* Effect.promise(() => inner.save({ kind: "state", key: at, expected: raw.revision, value: {} }))
    armed = true
    const reading = yield* Effect.forkChild(Effect.flip(states.read(bound)))
    yield* Effect.promise(() => entered.promise)
    yield* installations.remove(key, old.revision)
    const replacement = yield* installations.create(installation(key.plugin), manifest)
    assert.notEqual(replacement.installationId, old.installationId)
    release.resolve()
    assert.equal((yield* Fiber.join(reading))._tag, "InvalidValue")
    assert.equal((yield* states.read((yield* states.resolve(ref)).ref)).value, 0)
  }).pipe(Effect.ensuring(Effect.sync(() => { release.resolve() }))))
})
