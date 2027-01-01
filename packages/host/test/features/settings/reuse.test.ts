import type { Json } from "@extension-foundation/core"
import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { ann, bob, key, run, value, secretSetting, world, createMemoryStorage } from "./support.ts"

const objectRecord = (value: Json): value is { readonly [key: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const origins = { token: ["https://api.example.com"] }
const prepare = async (storage = createMemoryStorage()) => {
  const given = world([value("mine"), value("shared", { for: "everyone" }), secretSetting("token")], storage)
  const old = given.installationId
  await run(given, (settings) => Effect.gen(function* () {
    yield* settings.save(key, ann, { mine: "Ann", token: "never-transfer" }, origins)
    yield* settings.save(key, bob, { mine: "Bob" })
    yield* settings.save(key, ann, { shared: "Team" })
    yield* settings.retire(key, { installationId: old, what: "secrets" })
  }))
  given.installed = false
  given.archived = { key, installationId: old, revision: 7, digest: "sha256:old", source: "reviewed", data: "old-data", generation: 1, version: "1.0.0", removedAt: 0 }
  given.slot = { key, domainId: "domain", generationSequence: 2, revision: 10, condition: "condition", basis: "basis", receipts: [],
    pending: { installationId: "fresh", owner: "owner", basis: "basis", successorBasis: "next", payload: "reviewed", stageClaimed: true,
      binding: { operation: "reuse-operation", action: "install", choice: "opaque-reviewed-choice", by: ann, acceptedAt: 0, expiresAt: 10000 },
      request: { domainId: "domain", attemptId: "reuse-operation", basis: "basis", candidate: { generationId: "new", closureId: "new", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
      selection: { key, domainId: "domain", installationId: "fresh", generationId: "new", headRevision: "new", basis: "new", generation: 2, data: "fresh-data", version: "1.0.0", source: "reviewed", digest: "sha256:notes", enabled: true, runsAs: ann } } }
  return { given, request: { archiveInstallationId: old, archiveRevision: 7, installationId: "fresh", operation: "reuse-operation" } }
}

test("explicit reuse copies ordinary owners only and retries a lost acknowledgement without changing the archive", async () => {
  const inner = createMemoryStorage()
  let lose = false
  const storage = { ...inner, save: async (record: Parameters<typeof inner.save>[0]) => {
    const result = await inner.save(record)
    if (lose && record.kind === "settings" && record.key.includes("fresh/")) { lose = false; throw new Error("lost reply") }
    return result
  } }
  const { given, request } = await prepare(storage)
  const before = await inner.list("settings", { from: "", to: "~" })
  lose = true
  await run(given, (settings) => Effect.gen(function* () {
    assert.equal((yield* Effect.flip(settings.reuse(key, request, async () => true)))._tag, "StorageFailed")
    yield* settings.retire(key, { installationId: request.archiveInstallationId, what: "secrets" })
    yield* settings.reuse(key, request, async (facts) => facts.choice === "opaque-reviewed-choice" && facts.archive.revision === 7)
    yield* settings.reuse(key, request, async () => true)
    given.installationId = "fresh"; given.installed = true
    assert.equal((yield* settings.read(key, ann)).mine, "Ann")
    assert.equal((yield* settings.read(key, bob)).mine, "Bob")
    assert.equal((yield* settings.read(key, bob)).shared, "Team")
    assert.equal(yield* settings.secret(key, ann, "token"), undefined)
  }))
  const old = (await inner.list("settings", { from: "", to: "~" })).filter(({ key: at }) => !at.includes("fresh/"))
  assert.deepEqual(old, before)
  assert.equal(given.secrets.refs.size, 0)
})

test("refused, unstaged or schema-incompatible reuse never writes destination settings", async () => {
  for (const problem of ["authority", "stage", "schema"] as const) {
    const { given, request } = await prepare()
    const before = await given.storage.list("settings", { from: "", to: "~" })
    if (problem === "stage") {
      assert.ok(given.slot?.pending)
      const { stageClaimed: _claimed, ...pending } = given.slot.pending
      given.slot = { ...given.slot, pending }
    }
    if (problem === "schema") given.settings = [value("mine", { for: "everyone" }), value("shared", { for: "everyone" })]
    await run(given, (settings) => Effect.gen(function* () {
      assert.equal((yield* Effect.flip(settings.reuse(key, request, async () => problem !== "authority")))._tag, "InvalidValue")
    }))
    assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), before)
  }
})

test("a changed destination cannot be overwritten by exact-operation replay", async () => {
  const { given, request } = await prepare()
  await run(given, (settings) => settings.reuse(key, request, async () => true))
  const rows = await given.storage.list("settings", { from: "", to: "~" })
  const row = rows.find(({ key: at }) => at.includes("fresh/") && at.includes("person%3Aann"))
  assert.ok(row !== undefined)
  const value = row.value
  assert.ok(objectRecord(value))
  await given.storage.save({ kind: "settings", key: row.key, expected: row.revision, value: { ...value, values: { mine: "independent edit" } } })
  const before = await given.storage.list("settings", { from: "", to: "~" })
  await run(given, (settings) => Effect.gen(function* () {
    assert.equal((yield* Effect.flip(settings.reuse(key, request, async () => true)))._tag, "InvalidValue")
  }))
  assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), before)
})


test("borrowed rejected cleanup purges only its pristine staging copies and rejects an expired witness", async () => {
  const { given, request } = await prepare()
  await run(given, (settings) => settings.reuse(key, request, async () => true))
  let active = false
  const check = Effect.suspend(() => active ? Effect.void : Effect.fail(new StorageFailed({ cause: "cleanup-witness-closed" })))
  const witness = { key, target: { attemptId: request.operation, installationId: request.installationId, data: "fresh-data", digest: "sha256:notes" }, check }
  const before = await given.storage.list("settings", { from: "", to: "~" })
  await run(given, (settings) => Effect.gen(function* () {
    assert.equal((yield* Effect.flip(settings.discardReuse(witness)))._tag, "StorageFailed")
  }))
  assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), before)
  active = true
  await run(given, (settings) => settings.discardReuse(witness))
  const kept = await given.storage.list("settings", { from: "", to: "~" })
  assert.deepEqual(kept, before.filter(({ key: at }) => !at.includes("fresh/")))
})

test("cleanup of a rejected same-installation update never clears active settings", async () => {
  const { given, request } = await prepare()
  await run(given, (settings) => settings.reuse(key, request, async () => true))
  given.installationId = "fresh"; given.installed = true
  const before = await given.storage.list("settings", { from: "", to: "~" })
  await run(given, (settings) => settings.discardReuse({ key,
    target: { attemptId: "rejected-update", installationId: "fresh", data: "other-stage", digest: "sha256:notes" }, check: Effect.void }))
  assert.deepEqual(await given.storage.list("settings", { from: "", to: "~" }), before)
})
