import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import { oneOwner } from "../../src/index.ts"
import type { PluginStorage } from "../../src/index.ts"
import { withFeature } from "../features/installations/support.ts"
import { nativeInputs, ann, archiveOf, data, install, open, revisionOf, write } from "./host-support.ts"

const protectedRows = async (storage: PluginStorage) => ({
  state: await storage.list("state", { from: "", to: "~" }),
  settings: await storage.list("settings", { from: "", to: "~" }),
})

test("cold and daily cleanup preserve actual legacy Keep data and another selected owner's vault", async () => {
  const given = data()
  const origin = "https://api.example.com"
  given.archives.set("bob/b", archiveOf("bob/b", { settings: [
    { name: "token", title: "Token", kind: "secret", for: "everyone", sendTo: [origin] },
  ] }))
  const refs = new Set<string>()
  let vaultRemoves = 0
  const secrets = { ...given.secrets, put: async (ref: string, value: string) => {
    await given.secrets.put(ref, value)
    refs.add(ref)
  }, remove: async (...args: Parameters<typeof given.secrets.remove>) => {
    vaultRemoves += 1
    await given.secrets.remove(...args)
  } }
  const first = await open({ ...given, secrets })
  try {
    const area = await first.area("notes")
    await install(area, "acme/a")
    await install(area, "bob/b")
    assert.equal(await area.call(write, { text: "legacy user value" }, ann), "legacy user value")
    await area.saveSettings("bob/b", { token: "selected owner's secret" }, ann, { token: [origin] })
    await area.disable("acme/a", await revisionOf(area, "acme/a"), ann)
  } finally {
    assert.equal((await first.close()).settled, true)
  }
  // Seed the historical unmarked Keep fact through the real canonical owner, not the
  // new removal command (which must archive). Each scoped owner gets a fresh facade.
  await withFeature(given.reopenStorage(), ({ installations, archive }) => Effect.gen(function* () {
    const key = { area: "notes", plugin: "acme/a" }
    const prior = yield* installations.get(key)
    assert.ok(prior)
    assert.equal(prior.enabled, false)
    yield* installations.remove(key, prior.revision)
    assert.equal(yield* installations.get(key), undefined)
    assert.equal(yield* archive.get(key), undefined)
  }))
  const fresh = given.reopenStorage()
  const before = await protectedRows(fresh)
  assert.ok(before.state.length > 0, "real Keep left user state without an archive")
  assert.ok(before.settings.length > 0)
  assert.ok(refs.size > 0)
  for (const ref of refs) assert.equal(await given.secrets.get(ref), "selected owner's secret")
  const priorVaultRemoves = vaultRemoves
  let protectedRemoves = 0
  const storage: PluginStorage = { ...fresh, remove: async (...args) => {
    if (args[0] === "state" || args[0] === "settings") protectedRemoves += 1
    return fresh.remove(...args)
  } }
  const prepared = await prepareHost()
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const inputs = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": storage }, files: { "extension-foundation/host/files": given.files },
    capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] }, sources: { "extension-foundation/host/package-sources": [] },
    networkAllow: { "extension-foundation/host/network-allow": [] }, rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": given.history }, secrets: { "extension-foundation/host/secret-store": secrets },
  }
  await Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    const area = yield* commands.area("notes")
    yield* area.list()
    yield* TestClock.adjust("1 day")
    assert.deepEqual(yield* Effect.promise(() => protectedRows(storage)), before)
    assert.equal(protectedRemoves, 0)
    assert.equal(vaultRemoves, priorVaultRemoves)
    for (const ref of refs) assert.equal(yield* Effect.promise(() => given.secrets.get(ref)), "selected owner's secret")
  }).pipe(
    Effect.ensuring(Effect.flatMap(HostRoots, ({ commands }) => Effect.map(commands.close, report => assert.equal(report.settled, true)))),
    Effect.provide(Layer.provideMerge(prepared.prepared.layer(HostRoots, { inputs }), TestClock.layer())),
  ))
})
