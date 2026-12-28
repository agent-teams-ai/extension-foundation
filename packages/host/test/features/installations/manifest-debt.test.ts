import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"

test("lost direct removal replies retain cleanup debt after a previously clean pass", async () => {
  for (const owner of ["installation", "archive"]) {
    const inner = createMemoryStorage()
    let lose = false
    const storage = {
      ...inner,
      installationSlots: { ...inner.installationSlots, compare: async (record: Parameters<typeof inner.installationSlots.compare>[0]) => {
        const saved = await inner.installationSlots.compare(record)
        if (lose && owner === "installation" && saved.saved && record.value !== null && typeof record.value === "object" && "vacant" in record.value && record.value.vacant === true) {
          lose = false
          throw new Error("installation reply lost")
        }
        return saved
      } },
      remove: async (kind: Parameters<typeof inner.remove>[0], key: string, expected: number) => {
        const removed = await inner.remove(kind, key, expected)
        if (lose && owner === "archive" && kind === "archive" && removed) {
          lose = false
          throw new Error("archive reply lost")
        }
        return removed
      },
    }
    await withFeature(storage, ({ installations, archive, custody, sets }) => Effect.gen(function* () {
      const first = yield* installations.create(installation("acme/notes"), manifest)
      if (owner === "archive") {
        yield* archive.put({ key: first.key, version: first.version, digest: first.digest, source: first.source, data: first.data,
          generation: first.generation, installationId: first.installationId, removedAt: 1, revision: 0 }, undefined)
        yield* installations.remove(first.key, first.revision)
      }
      yield* archive.collectManifests(first.key.area)
      assert.equal(custody.collection(first.key.area), undefined)
      lose = true
      if (owner === "archive") {
        const kept = (yield* archive.get(first.key))!
        yield* Effect.flip(archive.remove(first.key, kept.installationId, kept.revision))
        assert.equal(yield* archive.get(first.key), undefined)
      } else {
        yield* Effect.flip(installations.remove(first.key, first.revision))
        assert.equal(yield* installations.get(first.key), undefined)
      }
      assert.ok(custody.collection(first.key.area) !== undefined)
      yield* sets.keepOnly(first.key, [])
      assert.equal(custody.collection(first.key.area), undefined)
      assert.equal(yield* Effect.promise(() => inner.read("manifest", recordKey(first.key.area, first.digest))), undefined)
    }))
  }
})
