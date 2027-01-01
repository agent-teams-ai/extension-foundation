import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { ann, createMemoryStorage, key, run, secretSetting, value, world } from "./support.ts"

const origin = "https://api.example.com"

for (const change of ["owner", "shared", "installation"] as const) {
  test(`a stale ${change} revision refuses the reviewed save before intent or vault effects`, async () => {
    const inner = createMemoryStorage()
    let writes = 0
    const given = world([value("server", { for: "everyone", default: origin }),
      value("mine"), secretSetting("token", [{ setting: "server" }])], {
      ...inner,
      save: async (record) => { writes += 1; return inner.save(record) },
    })
    await run(given, (settings) => Effect.gen(function* () {
      const form = yield* settings.review(key, ann, "person")
      assert.deepEqual(form.values, { mine: "", token: { secret: true, name: "token" } })
      assert.deepEqual(form.origins, { token: [origin] })
      assert.ok(Object.isFrozen(form.expected))
      assert.equal(JSON.stringify(form.expected), JSON.stringify({
        installationId: given.installationId, installationRevision: given.installationRevision,
        revision: "absent", owner: "person", sharedRevision: "absent",
      }))
      const shared = yield* settings.review(key, ann, "everyone")
      assert.equal(JSON.stringify(shared.expected), JSON.stringify({
        installationId: given.installationId, installationRevision: given.installationRevision,
        revision: "absent", owner: "everyone",
      }))
      assert.deepEqual(shared.values, { server: origin })
      assert.deepEqual(shared.origins, {})
      if (change === "owner") yield* settings.save(key, ann, { mine: "winner" })
      if (change === "shared") yield* settings.save(key, ann, { server: "https://other.example.com" })
      if (change === "installation") given.installationId = "another-installation"
      const before = writes
      const failure = yield* Effect.flip(settings.saveReviewed(key, ann,
        { expected: form.expected, values: { token: "private" }, shown: form.origins }))
      assert.equal(failure._tag, "InvalidValue")
      if (failure._tag === "InvalidValue") assert.deepEqual(failure.problems, ["settings review changed"])
      assert.equal(writes, before)
      assert.equal(given.secrets.refs.size, 0)
    }))
  })
}

test("a current single-owner review saves normally and an old no-op form is still stale", async () => {
  const given = world([secretSetting("token")])
  await run(given, (settings) => Effect.gen(function* () {
    const form = yield* settings.review(key, ann, "person")
    yield* settings.saveReviewed(key, ann, { expected: form.expected, values: { token: "private" }, shown: form.origins })
    assert.equal((yield* settings.secret(key, ann, "token"))?.value, "private")
    const failure = yield* Effect.flip(settings.saveReviewed(key, ann, { expected: form.expected, values: {} }))
    assert.equal(failure._tag, "InvalidValue")
    if (failure._tag === "InvalidValue") assert.deepEqual(failure.problems, ["settings review changed"])
  }))
})
