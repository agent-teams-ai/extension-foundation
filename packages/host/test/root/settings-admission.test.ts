import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect } from "effect"
import { HostError, oneOwner } from "../../src/index.ts"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { AreaCommands } from "../../src/features/commands/contracts/commands.ts"
import type { Data } from "./host-support.ts"
import { nativeInputs, ann, archiveOf, code, data, open } from "./host-support.ts"

const origin = "https://api.example.com"
const shown = { token: [origin] }
const gate = () => ({ entered: Effect.runSync(Deferred.make<void>()), release: Effect.runSync(Deferred.make<void>()) })
const wait = async (held: ReturnType<typeof gate>) => {
  await Effect.runPromise(Deferred.succeed(held.entered, undefined))
  await Effect.runPromise(Deferred.await(held.release))
}

/** The reviewed settings methods are private commands; public Area deliberately exposes no such methods. */
const withCommands = async (given: Data, body: (area: AreaCommands) => Promise<void>) => {
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("composition failed")
  const input = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": given.storage },
    files: { "extension-foundation/host/files": given.files },
    capabilities: { "extension-foundation/host/application-capabilities": given.capabilities ?? { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => {
      const bytes = given.archives.get(source.slice(4))
      if (bytes === undefined) throw new Error("missing test archive")
      return bytes
    } }] },
    networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": given.rights ?? oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": given.history },
    secrets: { "extension-foundation/host/secret-store": given.secrets },
  }
  return Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    const area = yield* commands.area("notes")
    yield* Effect.tryPromise(() => body(area)).pipe(Effect.ensuring(commands.close))
  }).pipe(Effect.provide(prepared.prepared.layer(HostRoots, { inputs: input }))))
}

for (const phase of ["intent", "put", "commit"] as const) {
  test(`a settings save admitted before revocation can finish its ${phase}; the queued next save cannot`, async (t) => {
    const base = data()
    base.archives.set("acme/a", archiveOf("acme/a", { settings: [
      { name: "token", title: "Token", kind: "secret", for: "everyone", sendTo: [origin] },
    ] }))
    const held = gate()
    let enabled = false
    let manage = true
    let puts = 0
    const owner = oneOwner(ann.id)
    const given = { ...base,
      rights: { ...owner, may: async (by: Parameters<typeof owner.may>[0], area: string, questions: Parameters<typeof owner.may>[2]) => {
        const answers = await owner.may(by, area, questions)
        return questions.map((question, index) => question.action === "host/manage" ? manage && answers[index] === true : answers[index] === true)
      } },
      storage: { ...base.storage, save: async (record: Parameters<typeof base.storage.save>[0]) => {
        const pending = typeof record.value === "object" && record.value !== null && "pending" in record.value
        if (enabled && record.kind === "settings" && (phase === "intent" ? pending : phase === "commit" && !pending)) {
          enabled = false
          await wait(held)
        }
        return base.storage.save(record)
      } },
      secrets: { ...base.secrets, put: async (ref: string, value: string) => {
        puts += 1
        if (enabled && phase === "put") { enabled = false; await wait(held) }
        await base.secrets.put(ref, value)
      } },
    }
    t.after(async () => { await Effect.runPromise(Deferred.succeed(held.release, undefined)) })
    await withCommands(given, async (area) => {
      try {
        await Effect.runPromise(Effect.flatMap(area.preview("mem:acme/a", ann, { connection: undefined, current: () => true }), (preview) => area.install(preview.preview, ann, "fresh", { connection: undefined, current: () => true })))
        const form = await Effect.runPromise(area.readSettings("acme/a", "everyone", ann))
        enabled = true
        const accepted = Effect.runPromise(area.saveSettingsReviewed("acme/a", { expected: form.expected, values: { token: "accepted" }, shown }, ann))
        await Effect.runPromise(Deferred.await(held.entered))
        const queued = Effect.runPromise(Effect.flip(area.saveSettings("acme/a", { token: "not-admitted" }, ann, shown)))
        manage = false
        await Effect.runPromise(Deferred.succeed(held.release, undefined))
        await accepted
        const refused = await queued
        assert.ok(refused instanceof HostError)
        assert.equal(refused.code, "not-allowed")
        assert.equal(puts, 1)
        const records = await base.storage.list("settings", { from: "", to: "~" })
        assert.equal(records.length, 1)
        const record = records[0]?.value
        assert.ok(record !== null && typeof record === "object" && "secrets" in record)
        const secrets = record.secrets
        assert.ok(secrets !== null && typeof secrets === "object" && "token" in secrets)
        const token = secrets.token
        assert.ok(token !== null && typeof token === "object" && "ref" in token && typeof token.ref === "string")
        assert.equal(await base.secrets.get(token.ref), "accepted")
      } finally {
        await Effect.runPromise(Deferred.succeed(held.release, undefined))
      }
    })
  })
}

test("queued settings retain their original actor, payload and displayed origins", async (t) => {
  const base = data()
  base.archives.set("acme/a", archiveOf("acme/a", { settings: [
    { name: "token", title: "Token", kind: "secret", for: "everyone", sendTo: [origin] },
  ] }))
  const held = gate()
  const seen: string[] = []
  const host = await open({ ...base, secrets: { ...base.secrets, put: async (ref, value) => {
    if (value === "first") await wait(held)
    seen.push(value)
    await base.secrets.put(ref, value)
  } } })
  t.after(async () => { await Effect.runPromise(Deferred.succeed(held.release, undefined)); await host.close() })
  const area = await host.area("notes")
  await area.install((await area.preview("mem:acme/a", ann)).preview, ann)
  const first = area.saveSettings("acme/a", { token: "first" }, ann, shown)
  await Effect.runPromise(Deferred.await(held.entered))
  const by = { kind: "person" as const, id: ann.id }
  const values = { token: "captured" }
  const displayed = { token: [origin] }
  const queued = area.saveSettings("acme/a", values, by, displayed)
  by.id = "bob"
  values.token = "changed"
  displayed.token[0] = "https://other.example.com"
  await Effect.runPromise(Deferred.succeed(held.release, undefined))
  await first
  await queued
  assert.deepEqual(seen, ["first", "captured"])
})
