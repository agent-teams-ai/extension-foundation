import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import { installation, manifest, withFeature } from "./support.ts"

test("5: a corrupted installation is reported as broken and stays untouched", async () => {
  const storage = createMemoryStorage()
  const corrupt = { nonsense: true }
  await withFeature(storage, ({ installations }) =>
    Effect.gen(function* () {
      for (const plugin of ["acme/a", "acme/b", "acme/c"]) {
        yield* installations.create(installation(plugin), manifest)
      }
      const key = "team/acme%2Fb/"
      yield* Effect.promise(() => storage.save({ kind: "installation", key, value: corrupt, expected: 1 }))
      const listed = yield* installations.list("team")
      assert.deepEqual(
        listed.items.map((item) => item.key.plugin),
        ["acme/a", "acme/c"],
      )
      assert.deepEqual(listed.broken, ["acme/b"])
      const failed = yield* Effect.flip(installations.get({ area: "team", plugin: "acme/b" }))
      assert.equal(failed._tag, "StorageFailed")
      yield* Effect.flip(installations.remove({ area: "team", plugin: "acme/b" }, 2))
      assert.deepEqual(yield* Effect.promise(() => storage.read("installation", key)), {
        key,
        revision: 2,
        value: corrupt,
      })
    }),
  )
})

test("6: a failure between the manifest and the installation leaves no installation and can be repeated", async () => {
  const inner = createMemoryStorage()
  let failing = true
  const storage: PluginStorage = {
    ...inner,
    save: async (record) => {
      if (failing && record.kind === "installation") {
        throw new Error("disk")
      }
      return inner.save(record)
    },
  }
  await withFeature(storage, ({ installations }) =>
    Effect.gen(function* () {
      const value = installation("acme/a")
      assert.equal((yield* Effect.flip(installations.create(value, manifest)))._tag, "StorageFailed")
      assert.equal(yield* installations.get(value.key), undefined)
      failing = false
      assert.equal((yield* installations.create(value, manifest)).revision, 1)
      assert.deepEqual(yield* installations.manifest("team", value.digest), manifest)
    }),
  )
})

test("remove keeps a manifest only while another installation refers to it", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      const first = installation("acme/a")
      const second = { ...installation("acme/b"), digest: first.digest }
      yield* installations.create(first, manifest)
      yield* installations.create(second, manifest)
      yield* installations.remove(first.key, 1)
      yield* installations.manifest("team", first.digest)
      yield* installations.remove(second.key, 1)
      assert.equal((yield* Effect.flip(installations.manifest("team", first.digest)))._tag, "NotFound")
    }),
  )
})

test("save and choices expect the revision that was read", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      const created = yield* installations.create(installation("acme/a"), manifest)
      const saved = yield* installations.save({ ...created, enabled: false })
      assert.equal(saved.revision, 2)
      assert.equal((yield* Effect.flip(installations.save(created)))._tag, "RevisionChanged")
      const empty = yield* installations.choices("team")
      assert.deepEqual(empty, { revision: 0, picked: {}, order: {} })
      const chosen = yield* installations.saveChoices("team", { ...empty, picked: { a: "b" } })
      assert.deepEqual(yield* installations.choices("team"), chosen)
      assert.equal((yield* Effect.flip(installations.saveChoices("team", empty)))._tag, "RevisionChanged")
    }),
  )
})

test("choices with a key that the record pattern cannot match are not stored", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) =>
    Effect.gen(function* () {
      const choices = { revision: 0, picked: { "a\nb": "x" }, order: {} }
      assert.equal((yield* Effect.flip(installations.saveChoices("team", choices)))._tag, "StorageFailed")
      assert.equal(yield* Effect.promise(() => storage.read("choices", "team/")), undefined)
    }),
  )
})
