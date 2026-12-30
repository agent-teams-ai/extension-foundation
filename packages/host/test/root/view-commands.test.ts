import assert from "node:assert/strict"
import test from "node:test"
import type { DraftMatch, Json } from "@extension-foundation/core"
import { Deferred, Effect } from "effect"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { AreaCommands } from "../../src/features/commands/contracts/commands.ts"
import type { ViewCommands } from "../../src/features/commands/contracts/view.ts"
import type { CapabilityOrigin } from "../../src/features/access/contracts/capabilities.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { encode, packageBytes, sha256 } from "../features/packages/support.ts"
import { nativeInputs, ann, memoryFiles } from "./host-support.ts"
const target = "app/mail/send"
const plugin = "acme/view"
const settingsPlace = "with/settings/panel"
const archive = (id = plugin) => {
  const withSettings = id === "with/settings"
  const view = encode("export function mount() {}\n")
  return packageBytes({ files: withSettings ? { "views/panel.js": view } : {}, manifest: {
    id, title: id, needs: [{ id: target, contract: "send-v1" }],
    contributes: withSettings
      ? [{ id: `${id}/send`, action: "add", target: settingsPlace, fields: { title: "Send" },
        views: [{ web: "views/panel.js", styles: "shared", html: false }], uses: [{ id: target }, { id: "host/settings" }] }]
      : [{ id: `${id}/send`, action: "add", target: "host/commands", fields: { title: "Send", run: target }, uses: [{ id: target }] }],
    opens: { places: withSettings ? [{ id: settingsPlace, exportName: "panel", kind: "panel", input: {} }] : [], items: [], operations: [], events: [] },
    files: withSettings ? [{ path: "views/panel.js", digest: `sha256:${sha256(view)}`, size: view.length, purpose: "view" }] : [],
    state: [{ id: `${id}/draft`, value: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      initial: { text: "" }, keep: "always", for: "object", allow: [], key: { type: "object", properties: { projectId: { type: "string" } }, required: ["projectId"] },
      object: { type: "app/project", id: ["projectId"] } }],
    settings: [{ kind: "value", name: "label", title: "Label", for: "person", schema: { type: "string" }, default: "initial" }],
  } })
}
const scenario = async <A, E>(body: (area: AreaCommands & ViewCommands, count: () => number, settingsReads: () => number,
  origins: () => readonly CapabilityOrigin[]) => Effect.Effect<A, E>, recordInput: (input: Json) => void = () => {}) => {
  let effects = 0
  const origins: CapabilityOrigin[] = []
  let settingsReads = 0
  const stored = createMemoryStorage()
  const storage: typeof stored = { ...stored, read: async (kind, key) => {
    if (kind === "settings") settingsReads += 1
    return stored.read(kind, key)
  } }
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("composition failed")
  const input = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": storage },
    files: { "extension-foundation/host/files": memoryFiles() },
    capabilities: { "extension-foundation/host/application-capabilities": {
      list: () => [{ id: target, contract: "send-v1", effect: "change" as const, input: { type: "object" }, output: { type: "integer" } }],
      run: async (_target: string, _input: Json, origin: CapabilityOrigin) => { recordInput(_input); origins.push(origin); effects += 1; return effects },
    } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => archive(source.slice(4)) }] },
    networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": createMemoryHistory() },
    secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
  }
  return Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    const area = yield* commands.area("team")
    const value = yield* body(area, () => effects, () => settingsReads, () => origins)
    yield* commands.close
    return value
  }).pipe(Effect.provide(prepared.prepared.layer(HostRoots, { inputs: input }))))
}
const installed = (area: AreaCommands, id = plugin, choice: "fresh" | "reuse" = "fresh") => Effect.flatMap(area.preview(`mem:${id}`, ann, { connection: undefined, current: () => true }), (preview) => area.install(preview.preview, ann, choice, { connection: undefined, current: () => true }))

test("asset tuple comes from the current contribution and fails after disable", async () => {
  await scenario((area) => Effect.gen(function* () {
    yield* installed(area, "with/settings")
    const item = (yield* area.viewItems(settingsPlace, ann))[0]
    assert.ok(item)
    const result = yield* area.assetFile(item.source, 0, "web")
    const view = encode("export function mount() {}\n")
    assert.equal(result.path, "views/panel.js")
    assert.equal(result.fileDigest, `sha256:${sha256(view)}`)
    assert.equal(result.size, view.length)
    assert.equal((yield* Effect.flip(area.assetFile(item.source, 0, "style"))).code, "unavailable")
    assert.equal((yield* Effect.flip(area.assetFile(item.source, 1, "web"))).code, "unavailable")
    const current = (yield* area.list()).find((entry) => entry.plugin === "with/settings")
    assert.ok(current)
    yield* area.disable("with/settings", current.revision, ann)
    assert.equal((yield* Effect.flip(area.assetFile(item.source, 0, "web"))).code, "unavailable")
  }))
})

test("a fresh view source passes its checked lifetime through Calls after a same-digest reinstall", async () => {
  await scenario((area, count, _reads, origins) => Effect.gen(function* () {
    yield* installed(area)
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    const first = (yield* area.viewItems("host/commands", ann))[0]
    assert.ok(first)
    assert.equal(yield* area.callFrom(first.source, target, { input: {}, open: [] }, ann), 1)
    assert.equal(origins()[0]?.installationId, first.source.installationId)
    const old = (yield* area.list()).find((entry) => entry.plugin === plugin)
    assert.ok(old)
    const removal = yield* area.previewRemoval(plugin, ann, { connection: undefined, current: () => true })
    yield* area.remove(removal.preview, ann, "keep", { connection: undefined, current: () => true })
    yield* installed(area, plugin, "reuse")
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    const fresh = (yield* area.viewItems("host/commands", ann))[0]
    assert.ok(fresh)
    assert.notEqual(fresh.source.installationId, first.source.installationId)
    assert.equal((yield* Effect.flip(area.callFrom(first.source, target, { input: {}, open: [] }, ann))).code, "unavailable")
    assert.equal(count(), 1)
    assert.equal(yield* area.callFrom(fresh.source, target, { input: {}, open: [] }, ann), 2)
    assert.equal(origins()[1]?.installationId, fresh.source.installationId)
  }))
})

test("real Host view call asks once, works after the grant, and old execution cannot revive", async () => {
  await scenario((area, count) => Effect.gen(function* () {
    yield* installed(area)
    yield* installed(area, "bob/sibling")
    const before = yield* area.viewItems("host/commands", ann)
    const item = before.find(({ plugin: id }) => id === plugin)
    const sibling = before.find(({ plugin: id }) => id === "bob/sibling")
    assert.ok(item !== undefined && sibling !== undefined)
    const refused = yield* Effect.flip(area.callFrom(item.source, target, { input: {}, open: [] }, ann))
    assert.equal(refused.code, "denied")
    assert.equal(count(), 0)
    const questions = yield* area.questions(ann)
    const question = questions.items[0]
    assert.ok(question !== undefined)
    assert.equal(question.caller.contribution, `${plugin}/send`)
    yield* area.answer(question, "always", ann)
    assert.equal(yield* area.callFrom(item.source, target, { input: {}, open: [] }, ann), 1)
    const permissions = yield* area.permissions(plugin, ann)
    yield* area.revoke(plugin, permissions.grants.map(({ id }) => id), ann)
    // Regrant without delivering a new topic projection: the old reference stays retired.
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    assert.equal((yield* Effect.flip(area.callFrom(item.source, target, { input: {}, open: [] }, ann))).code, "unavailable")
    assert.equal(count(), 1)
    const refreshed = (yield* area.viewItems("host/commands", ann)).find(({ plugin: id }) => id === plugin)
    assert.ok(refreshed !== undefined)
    assert.equal(yield* area.callFrom(refreshed.source, target, { input: {}, open: [] }, ann), 2)
    const current = (yield* area.list()).find(({ plugin: id }) => id === plugin)
    assert.ok(current !== undefined)
    yield* area.disable(plugin, current.revision, ann)
    const disabled = (yield* area.list()).find(({ plugin: id }) => id === plugin)
    assert.ok(disabled !== undefined)
    yield* area.enable(plugin, disabled.revision, ann)
    const next = yield* area.viewItems("host/commands", ann)
    assert.notEqual(next.find(({ plugin: id }) => id === plugin)?.source.executionId, item.source.executionId)
    assert.deepEqual(next.find(({ plugin: id }) => id === "bob/sibling")?.source, sibling.source)
    assert.equal((yield* Effect.flip(area.callFrom(item.source, target, { input: {}, open: [] }, ann))).code, "unavailable")
    assert.equal(count(), 2)
  }))
})

test("real Host reviewed personal settings reject a stale edit and expose the actual writer", async () => {
  await scenario((area) => Effect.gen(function* () {
    yield* installed(area)
    const review = yield* area.readSettings(plugin, "person", ann)
    assert.deepEqual(review.fields.map(({ name }) => name), ["label"])
    yield* area.saveSettingsReviewed(plugin, { expected: review.expected, values: { label: "new" } }, ann)
    const stale = yield* Effect.flip(area.saveSettingsReviewed(plugin, { expected: review.expected, values: { label: "old" } }, ann))
    assert.ok("_tag" in stale)
    assert.equal(stale._tag, "InvalidValue")
    assert.equal((yield* area.readSettings(plugin, "person", ann)).values.label, "new")
  }))
})


test("a change listener can list the newly committed Host state without holding its area permit", async () => {
  await scenario((area) => Effect.scoped(Effect.gen(function* () {
    const observed = Deferred.makeUnsafe<readonly string[]>()
    yield* area.changes(() => {
      Effect.runFork(Effect.flatMap(area.list(), (items) => Deferred.succeed(observed, items.map(({ plugin: id }) => id))))
    })
    yield* installed(area)
    assert.deepEqual(yield* Deferred.await(observed), [plugin])
  })))
})


test("view metadata reads settings only for an explicit host/settings declaration", async () => {
  await scenario((area, _count, reads) => Effect.gen(function* () {
    yield* installed(area)
    const before = reads()
    const privateItems = yield* area.viewItems("host/commands", ann)
    assert.equal(reads(), before, "a view without host/settings performs no settings storage read")
    assert.equal(privateItems.length, 1)
    assert.equal(Object.hasOwn(privateItems[0] ?? {}, "settings"), false)
    yield* installed(area, "with/settings")
    const allowedBefore = reads()
    const items = yield* area.viewItems(settingsPlace, ann)
    assert.ok(reads() > allowedBefore, "the declared settings facet reads its actual owner record")
    assert.equal(items.find(({ plugin: id }) => id === "with/settings")?.settings?.label, "initial")
    const after = reads()
    const actionItems = yield* area.viewItems("host/commands", ann)
    assert.equal(reads(), after, "the action without host/settings still performs no settings read")
    const action = actionItems.find(({ plugin: id }) => id === plugin)
    assert.ok(action)
    assert.equal(Object.hasOwn(action, "settings"), false)
  }))
})

test("ordinary draft hints require an authorized exact own-state opt-in and keep values unchanged", async () => {
  await scenario((area) => Effect.gen(function* () {
    yield* installed(area)
    const source = (yield* area.viewItems("host/commands", ann))[0]
    assert.ok(source !== undefined)
    const observe = (person = ann, projectId = "one", fields: readonly { plugin: string; state: string; field: string }[] = []) => Effect.scoped(Effect.gen(function* () {
      const result = yield* Deferred.make<{ readonly value: Json; readonly drafts?: readonly DraftMatch[] }, import("../../src/features/plugin-instance/contracts/errors.ts").CallFailed>()
      yield* area.watchState(source.source, { state: `${plugin}/draft`, itemKey: { projectId }, ordinaryDraftFields: fields }, person, {
        value: (value, drafts) => { Deferred.doneUnsafe(result, Effect.succeed({ value, ...(drafts === undefined ? {} : { drafts }) })) },
        refused: (failure) => { Deferred.doneUnsafe(result, Effect.fail(failure)) },
      })
      return yield* Deferred.await(result)
    }))
    const optIn = [{ plugin, state: `${plugin}/draft`, field: "/text" }]
    assert.deepEqual((yield* observe()).drafts, [])
    const first = yield* observe(ann, "one", optIn)
    assert.deepEqual(first.value, { text: "" })
    assert.equal(first.drafts?.length, 1)
    assert.deepEqual((yield* observe(ann, "one", optIn)).drafts, first.drafts)
    assert.notEqual((yield* observe(ann, "two", optIn)).drafts?.[0]?.match, first.drafts?.[0]?.match)
    assert.equal((yield* Effect.flip(observe({ kind: "person", id: "bob" }, "one", optIn)))._tag, "CallFailed")
    assert.deepEqual((yield* observe(ann, "one", [{ plugin, state: `${plugin}/settings`, field: "/text" }])).drafts, [])
    const encoded = JSON.stringify(first.drafts)
    assert.equal(encoded.includes(source.source.installationId), false)
    assert.equal(encoded.includes('"ann"'), false)
    assert.equal(encoded.includes('"one"'), false)
  }))
})


test("a grouped view call snapshots data and cannot replace the scalar target or actor", async () => {
  const inputs: Json[] = []
  await scenario((area, count, _reads, origins) => Effect.gen(function* () {
    yield* installed(area)
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    const item = (yield* area.viewItems("host/commands", ann))[0]
    assert.ok(item)
    const by = { kind: "person" as const, id: ann.id }
    const packet = { input: { text: "before" }, open: [], target: "foreign/target", by: { kind: "person", id: "other" } }
    const calling = area.callFrom(item.source, target, packet, by)
    packet.input.text = "after"
    by.id = "other"
    assert.equal(yield* calling, 1)
    assert.deepEqual(inputs, [{ text: "before" }])
    assert.equal(origins()[0]?.subject.id, ann.id)
    assert.equal(count(), 1)
  }), (input) => inputs.push(input))
})
