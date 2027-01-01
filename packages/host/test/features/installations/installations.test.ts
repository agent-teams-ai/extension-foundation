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
    installationSlots: {
      ...inner.installationSlots,
      compare: async (record) => {
        if (failing) throw new Error("disk")
        return inner.installationSlots.compare(record)
      },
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

test("removal returns before collection, which preserves every remaining installation reference", async () => {
  await withFeature(createMemoryStorage(), ({ installations, archive }) =>
    Effect.gen(function* () {
      const first = installation("acme/a")
      const second = { ...installation("acme/b"), digest: first.digest }
      yield* installations.create(first, manifest)
      yield* installations.create(second, manifest)
      yield* installations.remove(first.key, 1)
      yield* archive.collectManifests("team")
      yield* installations.manifest("team", first.digest)
      yield* installations.remove(second.key, 1)
      yield* installations.manifest("team", first.digest)
      yield* archive.collectManifests("team")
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

test("an installation or a manifest that could not be read back is not written", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) =>
    Effect.gen(function* () {
      const value = installation("acme/a")
      const extra = { ...value, runsAs: { ...value.runsAs, extra: true } }
      assert.equal((yield* Effect.flip(installations.create(extra, manifest)))._tag, "StorageFailed")
      const bad = { ...manifest, state: [{ ...manifest.state[0]!, keep: "sometimes" as "always" }] }
      assert.equal((yield* Effect.flip(installations.create(value, bad)))._tag, "StorageFailed")
      assert.equal((yield* Effect.flip(installations.create(installation(""), manifest)))._tag, "StorageFailed")
      for (const kind of ["installation", "manifest"] as const) {
        assert.deepEqual(yield* Effect.promise(() => storage.list(kind, { from: "a", to: "z" })), [])
      }
      const created = yield* installations.create(value, manifest)
      const broken = { ...created, runsAs: extra.runsAs }
      assert.equal((yield* Effect.flip(installations.save(broken)))._tag, "StorageFailed")
      assert.equal((yield* installations.get(value.key))?.revision, 1)
    }),
  )
})

test("a corrupted installation is not saved over, and areas and neighbours are listed apart", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) =>
    Effect.gen(function* () {
      const created = yield* installations.create(installation("acme/notes"), manifest)
      yield* installations.create(installation("acme/notes-extra"), manifest)
      yield* installations.create(installation("acme/notes", "other"), manifest)
      const plugins = (area: string) =>
        Effect.map(installations.list(area), (listed) => listed.items.map((item) => item.key.plugin))
      assert.deepEqual(yield* plugins("team"), ["acme/notes-extra", "acme/notes"])
      assert.deepEqual(yield* plugins("other"), ["acme/notes"])
      const key = "team/acme%2Fnotes/"
      yield* Effect.promise(() => storage.save({ kind: "installation", key, value: null, expected: 1 }))
      const refused = yield* Effect.flip(installations.save({ ...created, revision: 2 }))
      assert.equal(refused._tag, "StorageFailed")
      assert.deepEqual(yield* Effect.promise(() => storage.read("installation", key)), {
        key,
        revision: 2,
        value: null,
      })
    }),
  )
})

test("the digest of an installation is read once, so record and manifest agree", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      let reads = 0
      const value = {
        ...installation("acme/a"),
        get digest() {
          reads += 1
          return reads === 1 ? "sha256:first" : "sha256:second"
        },
      }
      const created = yield* installations.create(value, manifest)
      assert.equal(created.digest, "sha256:first")
      assert.equal((yield* installations.get(value.key))?.digest, "sha256:first")
      yield* installations.manifest("team", "sha256:first")
    }),
  )
})

// Answers `first` once and `later` from then on.
const changing = <T>(first: T, later: T) => {
  let reads = 0
  return () => (reads++ === 0 ? first : later)
}

test("the key of a created installation names the record that was checked", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      let areaReads = 0
      let pluginReads = 0
      const area = changing("team", "other")
      const plugin = changing("acme/a", "acme/b")
      const key = {
        get area() {
          areaReads += 1
          return area()
        },
        get plugin() {
          pluginReads += 1
          return plugin()
        },
      }
      const created = yield* installations.create({ ...installation("acme/a"), key }, manifest)
      assert.equal(areaReads, 1)
      assert.equal(pluginReads, 1)
      assert.deepEqual(created.key, { area: "team", plugin: "acme/a" })
      const found = yield* installations.get({ area: "team", plugin: "acme/a" })
      assert.deepEqual(found?.key, { area: "team", plugin: "acme/a" })
      assert.equal(yield* installations.get({ area: "other", plugin: "acme/b" }), undefined)
    }),
  )
})

test("a saved installation is written under the key it carries", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      const created = yield* installations.create(installation("acme/a"), manifest)
      const plugin = changing("acme/a", "acme/b")
      const key = {
        area: "team",
        get plugin() {
          return plugin()
        },
      }
      yield* installations.save({ ...created, key })
      assert.deepEqual((yield* installations.get(created.key))?.key, created.key)
    }),
  )
})

test("a manifest is read once, so what was checked is what is stored", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) =>
    Effect.gen(function* () {
      const title = changing<unknown>("Notes", 5)
      const got = {
        ...manifest,
        get title() {
          return title() as string
        },
      }
      yield* installations.create(installation("acme/a"), got)
      assert.equal((yield* installations.manifest("team", "sha256:acme/a")).title, "Notes")

      const json = changing<unknown>(manifest, { ...manifest, title: 5 })
      const told = Object.defineProperty({ ...manifest }, "toJSON", { value: () => json() })
      yield* installations.create(installation("acme/b"), told)
      assert.equal((yield* installations.manifest("team", "sha256:acme/b")).title, "Notes")
    }),
  )
})
