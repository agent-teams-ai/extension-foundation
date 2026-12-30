import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
const target = "acme/notes/title"

test("TEST prototype: shared custody serializes a choice with selection, while Choices CAS rejects stale restore", async () => {
  await withFeature(createMemoryStorage(), ({ installations, custody }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const shown = yield* installations.observe(key)
    const before = yield* installations.choices(key.area)
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const choice = yield* Effect.forkChild(custody.share(key, Effect.gen(function* () {
      const current = yield* installations.observe(key)
      assert.equal(current.condition, shown.condition)
      assert.equal(current.pending, undefined)
      yield* Deferred.succeed(entered, undefined)
      yield* Deferred.await(release)
      return yield* installations.saveChoices(key.area, { ...before, picked: { [target]: "acme/notes/reviewer" } })
    })), { startImmediately: true })
    yield* Deferred.await(entered)
    const update = yield* Effect.forkChild(installations.reserveAdmitted(shown, draftOf(shown, "next"), () => Effect.void), { startImmediately: true })
    yield* Deferred.succeed(release, undefined)
    const selected = yield* Fiber.join(choice)
    yield* Fiber.join(update)
    const current = yield* installations.observe(key)
    assert.notEqual(current.condition, shown.condition)
    assert.notEqual(current.pending, undefined)
    const stale = yield* custody.share(key, installations.observe(key))
    assert.notEqual(stale.condition, shown.condition, "update first must refuse the reviewed slot")
    const changed = yield* installations.saveChoices(key.area, { ...selected, picked: { [target]: "acme/notes/other" } })
    assert.equal((yield* Effect.flip(installations.saveChoices(key.area, { ...selected, picked: {} })))._tag, "RevisionChanged")
    assert.deepEqual(yield* installations.choices(key.area), changed)
  }))
})

test("TEST prototype: a reserved update and an intervening choice each refuse the stale snapshot", async () => {
  await withFeature(createMemoryStorage(), ({ installations, custody }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const shown = yield* installations.observe(key)
    const choices = yield* installations.choices(key.area)
    const apply = (condition: string, revision: number, previous: string | undefined, next: string | undefined) =>
      custody.share(key, Effect.gen(function* () {
        const slot = yield* installations.observe(key)
        const current = yield* installations.choices(key.area)
        if (slot.condition !== condition || slot.pending !== undefined || current.revision !== revision || current.picked[target] !== previous) return false
        const picked = { ...current.picked }
        if (next === undefined) delete picked[target]
        else picked[target] = next
        yield* installations.saveChoices(key.area, { ...current, picked })
        return true
      }))
    assert.equal(yield* apply(shown.condition, choices.revision, undefined, "acme/notes/reviewer"), true)
    const selected = yield* installations.choices(key.area)
    assert.equal(yield* apply(shown.condition, selected.revision, "acme/notes/reviewer", "acme/notes/other"), true)
    assert.equal(yield* apply(shown.condition, selected.revision, "acme/notes/reviewer", undefined), false)
    assert.equal((yield* installations.choices(key.area)).picked[target], "acme/notes/other")
    const reserved = yield* installations.reserveAdmitted(shown, draftOf(shown, "first"), () => Effect.void)
    assert.notEqual(reserved.pending, undefined)
    const last = yield* installations.choices(key.area)
    assert.equal(yield* apply(shown.condition, last.revision, "acme/notes/other", undefined), false)
    assert.deepEqual(yield* installations.choices(key.area), last)
  }))
})
