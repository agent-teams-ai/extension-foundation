import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
const ref = { key, state: "acme/notes/count", subject: { kind: "person" as const, id: "alice" } }

test("reexecuting the same create Effect allocates a fresh installation lifetime and set", async () => {
  await withFeature(createMemoryStorage(), ({ installations, states, sets }) => Effect.gen(function* () {
    const create = installations.create(installation(key.plugin), manifest)
    const first = yield* create
    const { ref: bound } = yield* states.resolve(ref)
    yield* states.write(bound, { value: 7, activity: "old" })
    yield* installations.remove(key, first.revision)
    const second = yield* create
    assert.notEqual(second.installationId, first.installationId)
    assert.notEqual(second.data, first.data)
    assert.notEqual(second.generationId, first.generationId)
    assert.equal(second.domainId, first.domainId)
    assert.ok(second.generationSequence > first.generationSequence)
    assert.equal((yield* states.read(ref)).value, 0)
    const stale = yield* Effect.flip(states.write(bound, { value: 8, activity: "late" }))
    assert.equal(stale._tag, "InvalidValue")
    assert.equal((yield* sets.read(key, first.data))[0]?.value, 7)
  }))
})
