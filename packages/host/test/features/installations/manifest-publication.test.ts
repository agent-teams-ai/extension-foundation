import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"
import { committedOf, draftOf } from "./selection-support.ts"

const area = "team"
const orphan = "sha256:unrelated"

test("unrelated blocked orphan cleanup cannot delay publication acknowledgement or disable", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const storage = { ...inner, remove: async (kind: Parameters<typeof inner.remove>[0], key: string, expected: number) => {
    if (kind === "manifest" && key === recordKey(area, orphan)) { entered.resolve(); await release.promise }
    return inner.remove(kind, key, expected)
  } }
  await withFeature(storage, ({ installations, archive, custody }) => Effect.provide(Effect.gen(function* () {
    yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), { ...manifest, id: "bob/notes" })
    const seen = yield* installations.observe(other.key)
    const draft = draftOf(seen, "publish")
    const reserved = yield* installations.reserve(seen, draft)
    yield* archive.saveManifest(area, draft.target!.digest, { ...manifest, id: "bob/notes", version: "2.0.0" })
    yield* archive.saveManifest(area, orphan, manifest)
    const collecting = yield* Effect.forkChild(archive.collectManifests(area))
    yield* Effect.promise(() => entered.promise)
    const publishing = yield* Effect.forkChild(Effect.exit(installations.complete(reserved, committedOf(reserved))), { startImmediately: true })
    yield* TestClock.adjust("10 seconds")
    const publication = yield* Fiber.join(publishing)
    const selected = Exit.isSuccess(publication) ? publication.value.installation : undefined
    let disabled = false
    if (selected !== undefined) {
      const disabling = yield* Effect.forkChild(Effect.exit(installations.save({ ...selected, enabled: false })), { startImmediately: true })
      yield* TestClock.adjust("10 seconds")
      const saved = yield* Fiber.join(disabling)
      disabled = Exit.isSuccess(saved) && !saved.value.enabled
    }
    release.resolve()
    yield* Fiber.join(collecting)
    assert.ok(Exit.isSuccess(publication))
    assert.equal(disabled, true)
    assert.ok(custody.collection(area) !== undefined, "publication debt survives the older collector snapshot")
    yield* archive.collectManifests(area)
    assert.equal((yield* installations.get(other.key))?.enabled, false)
    assert.equal(custody.collection(area), undefined)
  }), TestClock.layer()))
})
