import assert from "node:assert/strict"
import test from "node:test"
import { canonicalJson } from "@extension-foundation/core"
import { SourceAnswer } from "../../src/features/connections/application/ports/page.ts"
import { openSession } from "../../src/features/connections/application/records/open-session.ts"
import { refusalOf } from "../../src/features/connections/composition/refusal.ts"
import { HostError } from "../../src/features/commands/index.ts"
import { CallFailed } from "../../src/features/plugin-instance/contracts/errors.ts"
import type { ServerMessage } from "../../src/features/connections/contracts/messages.ts"
import type { DraftMatch, Json } from "@extension-foundation/core"
import { Deferred, Effect, Exit, Fiber, Queue, Scope } from "effect"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { AreaCommands } from "../../src/features/commands/contracts/commands.ts"
import type { ViewCommands } from "../../src/features/commands/contracts/view.ts"
import type { Connections, OpeningOwner } from "../../src/features/connections/contracts/connections.ts"
import type { AssetDelivery } from "../../src/features/connections/index.ts"
import type { CapabilityOrigin } from "../../src/features/access/contracts/capabilities.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage, withTestOpening } from "../../src/testing.ts"
import { areaConnection } from "../../src/composition/area-connection.ts"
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
const boundPlace = "acme/view/tabs"
const nestedPlace = "acme/view/inner"
const boundArchive = () => {
  const view = encode("export function mount() {}\n")
  return packageBytes({ files: { "views/panel.js": view }, manifest: {
    id: plugin, title: plugin, needs: [{ id: target, contract: "send-v1" }],
    contributes: [{ id: `${plugin}/send`, action: "add", target: boundPlace, fields: { title: "History" },
      views: [{ web: "views/panel.js", styles: "shared", html: false }], uses: [{ id: target, on: { projectId: "projectId" } }] }],
    opens: { places: [{ id: boundPlace, exportName: "tabs", kind: "tab", input: { type: "object", properties: { projectId: { type: "string" } }, required: ["projectId"], additionalProperties: false } },
      { id: nestedPlace, exportName: "inner", kind: "panel", input: { type: "object", properties: { entryId: { type: "string" } }, required: ["entryId"], additionalProperties: false } }], items: [], operations: [], events: [] },
    files: [{ path: "views/panel.js", digest: `sha256:${sha256(view)}`, size: view.length, purpose: "view" }], state: [], settings: [],
  } })
}
const nestedPlugin = "carol/risk"
const nestedArchive = () => {
  const view = encode("export function mount() {}\n")
  return packageBytes({ files: { "views/panel.js": view }, manifest: {
    id: nestedPlugin, title: nestedPlugin, needs: [{ id: target, contract: "send-v1" }],
    contributes: [{ id: `${nestedPlugin}/panel`, action: "add", target: nestedPlace, fields: { title: "Risk" },
      input: { entry: "entryId" }, views: [{ web: "views/panel.js", styles: "shared", html: false }], uses: [{ id: target, on: "every" }] }],
    opens: { places: [], items: [], operations: [], events: [] },
    files: [{ path: "views/panel.js", digest: `sha256:${sha256(view)}`, size: view.length, purpose: "view" }], state: [], settings: [],
  } })
}
const scenario = async <A, E>(body: (area: AreaCommands & ViewCommands, count: () => number, settingsReads: () => number,
  origins: () => readonly CapabilityOrigin[], connections: Connections<AssetDelivery>) => Effect.Effect<A, E>, recordInput: (input: Json) => void = () => {}, hold?: () => Promise<void>, bound = false) => {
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
      list: () => [{ id: target, contract: "send-v1", effect: hold === undefined ? "change" as const : "read" as const, input: { type: "object" }, output: { type: "integer" }, ...(bound ? { object: { type: "app/project", id: ["projectId"] } } : {}) }],
      run: async (_target: string, _input: Json, origin: CapabilityOrigin) => { recordInput(_input); origins.push(origin); effects += 1; await hold?.(); return effects },
    } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => bound ? (source.slice(4) === nestedPlugin ? nestedArchive() : boundArchive()) : archive(source.slice(4)) }] },
    networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": createMemoryHistory() },
    secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
  }
  return Effect.runPromise(Effect.gen(function* () {
    const { commands, connections } = yield* HostRoots
    const area = yield* commands.area("team")
    const value = yield* body(area, () => effects, () => settingsReads, () => origins, connections)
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
    assert.equal((yield* area.callFrom(first.source, target, { input: {}, open: [] }, ann)).value, 1)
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
    assert.equal((yield* area.callFrom(fresh.source, target, { input: {}, open: [] }, ann)).value, 2)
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
    assert.equal((yield* area.callFrom(item.source, target, { input: {}, open: [] }, ann)).value, 1)
    const permissions = yield* area.permissions(plugin, ann)
    yield* area.revoke(plugin, permissions.grants.map(({ id }) => id), ann)
    // Regrant without delivering a new topic projection: the old reference stays retired.
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    assert.equal((yield* Effect.flip(area.callFrom(item.source, target, { input: {}, open: [] }, ann))).code, "unavailable")
    assert.equal(count(), 1)
    const refreshed = (yield* area.viewItems("host/commands", ann)).find(({ plugin: id }) => id === plugin)
    assert.ok(refreshed !== undefined)
    assert.equal((yield* area.callFrom(refreshed.source, target, { input: {}, open: [] }, ann)).value, 2)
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
    assert.equal((yield* calling).value, 1)
    assert.deepEqual(inputs, [{ text: "before" }])
    assert.equal(origins()[0]?.subject.id, ann.id)
    assert.equal(count(), 1)
  }), (input) => inputs.push(input))
})


test("a live connection never receives a held view result after revoke or disable", async () => {
  for (const action of ["revoke", "disable"] as const) for (const command of ["callFrom", "runPrepared"] as const) {
    const entered = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    let settled = false
    await scenario((area, _count, _reads, _origins, connections) => Effect.gen(function* () {
      yield* installed(area)
      yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
      const frames: Array<{ kind: string; id?: number; value?: unknown }> = []
      let notify = () => {}
      const waitFor = async (predicate: (frame: typeof frames[number]) => boolean) => {
        for (;;) {
          const found = frames.find(predicate)
          if (found !== undefined) return found
          await new Promise<void>(resolve => { notify = resolve })
        }
      }
      const connection = yield* connections.open({ area: "team", by: ann, send: text => { frames.push(JSON.parse(text)); notify() } })
      connection.receive(JSON.stringify({ kind: "hello", format: 1 }))
      yield* Effect.promise(() => waitFor(frame => frame.kind === "ready"))
      connection.receive(JSON.stringify({ kind: "watch", id: 1, topic: { part: "commands" } }))
      const shown = yield* Effect.promise(() => waitFor(frame => frame.kind === "value" && frame.id === 1))
      const reference = /"reference":"([^"]+)"/u.exec(JSON.stringify(shown.value))?.[1]
      assert.ok(reference)
      const args = command === "callFrom" ? { from: { reference }, target, input: {}, open: [] }
        : { prepared: { prepared: canonicalJson({ from: { reference, plugin, version: "1.0.0", contribution: `${plugin}/send` }, target, input: {} }) }, open: [] }
      connection.receive(JSON.stringify({ kind: "ask", id: 2, command, args }))
      yield* Effect.promise(() => entered.promise)
      if (action === "revoke") {
        const permissions = yield* area.permissions(plugin, ann)
        yield* area.revoke(plugin, permissions.grants.map(({ id }) => id), ann)
      } else {
        const current = (yield* area.list()).find(entry => entry.plugin === plugin)
        assert.ok(current)
        yield* area.disable(plugin, current.revision, ann)
      }
      assert.equal(settled, false)
      release.resolve()
      const response = yield* Effect.promise(() => waitFor(frame => frame.id === 2))
      assert.equal(settled, true)
      assert.equal(response.kind, "refused")
      assert.equal(frames.some(frame => frame.id === 2 && frame.kind === "answer"), false)
      yield* Effect.promise(() => connection.close())
    }), () => {}, async () => { entered.resolve(); await release.promise; settled = true })
  }
})


test("dispatch rechecks the actual captured source after a grant or generation is retired", async () => {
  for (const action of ["revoke", "disable"] as const) {
    await scenario((area) => Effect.scoped(Effect.gen(function* () {
      yield* installed(area)
      yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
      const item = (yield* area.viewItems("host/commands", ann))[0]
      assert.ok(item)
      const result = yield* area.callFrom(item.source, target, { input: {}, open: [] }, ann)
      assert.equal(result.value, 1)
      assert.equal(result.current(), true)
      const dispatch = (bindingCurrent: boolean) => Effect.gen(function* () {
        const context = yield* Effect.context<never>()
        const scope = yield* Effect.scope
        const frames = yield* Queue.unbounded<ServerMessage>()
        const connection = openSession({
          read: () => Effect.succeed([]), observe: () => Effect.void,
          ask: () => Effect.succeed(new SourceAnswer("source", result.value, result.current)),
          assetFile: () => Effect.fail(new HostError("unavailable")),
          claimFile: () => Effect.fail(new HostError("unavailable")),
          sourceCurrent: () => bindingCurrent, onSourceRevoked: () => () => {}, clear: () => {},
        }, (text) => { Queue.offerUnsafe(frames, JSON.parse(text) as ServerMessage) }, {
          newClaim: () => "unused", resourceUnavailable: () => false,
          fork: (work) => { Effect.runForkWith(context)(Effect.forkIn(work, scope)) },
          run: Effect.runPromiseWith(context), refusal: refusalOf, report: () => {},
          failure: (code, retry) => new HostError(code, undefined, code, retry), released: () => {},
        }, { claimsEnabled: false })
        yield* Effect.addFinalizer(() => Effect.promise(connection.close))
        connection.receive('{"kind":"hello","format":1}')
        yield* Queue.take(frames)
        connection.receive(JSON.stringify({ kind: "ask", id: 1, command: "callFrom", args: { from: { reference: "source" }, target, input: {}, open: [] } }))
        return yield* Queue.take(frames)
      })
      assert.deepEqual(yield* dispatch(false), { kind: "refused", id: 1, code: "unavailable", retry: "later" })
      if (action === "revoke") {
        const permissions = yield* area.permissions(plugin, ann)
        yield* area.revoke(plugin, permissions.grants.map(({ id }) => id), ann)
      } else {
        const current = (yield* area.list()).find(entry => entry.plugin === plugin)
        assert.ok(current)
        yield* area.disable(plugin, current.revision, ann)
      }
      assert.equal(result.current(), false)
      // The real Host result crosses the dispatch seam only after lifecycle retirement.
      // Keep the binding live so this tests the captured authority, not reprojection.
      assert.deepEqual(yield* dispatch(true), { kind: "refused", id: 1, code: "unavailable", retry: "later" })
    })))
  }
})


test("each Host change subscription owns its lifetime when callbacks are identical", async () => {
  await scenario((area) => Effect.gen(function* () {
    const first = Scope.makeUnsafe()
    const second = Scope.makeUnsafe()
    let calls = 0
    const listener = () => { calls += 1 }
    try {
      yield* Scope.provide(area.changes(listener), first)
      yield* Scope.provide(area.changes(listener), second)
      yield* area.choose("app/test/point", undefined, ann)
      assert.equal(calls, 2)
      yield* Scope.close(first, Exit.void)
      yield* area.choose("app/test/point", undefined, ann)
      assert.equal(calls, 3)
      yield* Scope.close(second, Exit.void)
      yield* area.choose("app/test/point", undefined, ann)
      assert.equal(calls, 3)
    } finally {
      yield* Scope.close(first, Exit.void)
      yield* Scope.close(second, Exit.void)
    }
  }))
})

test("closing one Host change subscription during delivery preserves its sibling", async () => {
  await scenario((area) => Effect.gen(function* () {
    const first = Scope.makeUnsafe()
    const second = Scope.makeUnsafe()
    let calls = 0
    const listener = () => {
      calls += 1
      if (calls === 1) Effect.runSync(Scope.close(first, Exit.void))
    }
    try {
      yield* Scope.provide(area.changes(listener), first)
      yield* Scope.provide(area.changes(listener), second)
      yield* area.choose("app/test/point", undefined, ann)
      assert.equal(calls, 2)
      yield* area.choose("app/test/point", undefined, ann)
      assert.equal(calls, 3)
    } finally {
      yield* Scope.close(first, Exit.void)
      yield* Scope.close(second, Exit.void)
    }
  }))
})


test("app-opened views keep separate project authority through revoke and regrant", { timeout: 10000 }, async () => {
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let held = false
  let settled = false
  await scenario((area, count, _reads, _origins, connections) => Effect.gen(function* () {
    yield* installed(area)
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    const grant7 = new AbortController(), grant8 = new AbortController()
    const already = new AbortController()
    already.abort()
    const request = { place: boundPlace, contribution: `${plugin}/send`, target, input: { projectId: "P7" },
      signal: already.signal, current: () => true, onRevoked: () => assert.fail("not opened") }
    const refusedAborted = yield* Effect.flip(connections.open({ area: "team", by: ann, send: () => {}, display: { openInstance: request } }))
    assert.ok(refusedAborted instanceof HostError)
    assert.equal(refusedAborted.code, "unavailable")
    const allowed = new AbortController()
    const refusedInput = yield* Effect.flip(connections.open({ area: "team", by: ann, send: () => {}, display: { openInstance: { ...request, signal: allowed.signal, input: { projectId: 7 } } } }))
    assert.ok(refusedInput instanceof HostError)
    assert.equal(refusedInput.code, "bad-value")
    const refusedTarget = yield* Effect.flip(connections.open({ area: "team", by: ann, send: () => {}, display: { openInstance: { ...request, signal: allowed.signal, target: "app/other/read" } } }))
    assert.ok(refusedTarget instanceof HostError)
    assert.equal(refusedTarget.code, "unavailable")
    const connect = (projectId: string, signal: AbortSignal) => Effect.gen(function* () {
      const frames: Array<{ kind: string; id?: number; value?: unknown }> = []
      let revoked = 0
      let privilegedCache: string | undefined = `cache:${projectId}`
      let notify = () => {}
      const wait = async (predicate: (frame: typeof frames[number]) => boolean) => {
        for (;;) {
          const found = frames.find(predicate)
          if (found !== undefined) {return found}
          await new Promise<void>(resolve => { notify = resolve })
        }
      }
      const connection = yield* connections.open({
        area: "team", by: ann, send: text => { frames.push(JSON.parse(text)); notify() },
        display: { openInstance: { place: boundPlace, contribution: `${plugin}/send`, target, input: { projectId }, signal, current: () => !signal.aborted, onRevoked: () => { revoked += 1; privilegedCache = undefined } } },
      })
      connection.receive(JSON.stringify({ kind: "hello", format: 1 }))
      yield* Effect.promise(() => wait(frame => frame.kind === "ready"))
      connection.receive(JSON.stringify({ kind: "watch", id: 1, topic: { part: "place", place: boundPlace } }))
      const shown = yield* Effect.promise(() => wait(frame => frame.kind === "value" && frame.id === 1))
      const reference = /"reference":"([^"]+)"/u.exec(JSON.stringify(shown.value))?.[1]
      assert.ok(reference)
      const ask = (id: number, object: string) => { connection.receive(JSON.stringify({ kind: "ask", id, command: "callFrom", args: { from: { reference }, target, input: { projectId: object }, open: [] } })) }
      return { connection, frames, wait, ask, reference, revoked: () => revoked, cache: () => privilegedCache }
    })
    const o1 = yield* connect("P7", grant7.signal)
    const o2 = yield* connect("P7", grant7.signal)
    const p8 = yield* connect("P8", grant8.signal)
    assert.notEqual(o1.reference, o2.reference)
    o1.ask(2, "P8")
    assert.equal((yield* Effect.promise(() => o1.wait(frame => frame.id === 2))).kind, "refused")
    assert.equal(count(), 0)
    yield* Effect.promise(() => o1.connection.close())
    o2.ask(2, "P7")
    assert.equal((yield* Effect.promise(() => o2.wait(frame => frame.id === 2))).kind, "answer")
    p8.ask(2, "P8")
    assert.equal((yield* Effect.promise(() => p8.wait(frame => frame.id === 2))).kind, "answer")
    held = true
    o2.ask(3, "P7")
    yield* Effect.promise(() => entered.promise)
    assert.equal(count(), 3, "the synthetic owner computed the third result before publication")
    grant7.abort()
    assert.equal(o1.revoked(), 0)
    assert.equal(o2.revoked(), 1)
    assert.equal(p8.revoked(), 0)
    assert.equal(o2.cache(), undefined)
    assert.equal(p8.cache(), "cache:P8")
    const fresh7 = new AbortController()
    const o3 = yield* connect("P7", fresh7.signal)
    assert.notEqual(o3.reference, o2.reference)
    release.resolve()
    yield* Effect.promise(() => release.promise)
    // The physical owner settles even though its former connection cannot deliver.
    yield* Effect.promise(async () => { while (!settled) { await new Promise(resolve => setTimeout(resolve, 0)) } })
    assert.equal((yield* Effect.promise(() => o2.wait(frame => frame.id === 3))).kind, "refused")
    assert.equal(o2.frames.some(frame => frame.id === 3 && frame.kind === "answer"), false)
    o2.ask(4, "P7")
    assert.equal((yield* Effect.promise(() => o2.wait(frame => frame.id === 4))).kind, "refused")
    held = false
    o3.ask(2, "P7")
    assert.equal((yield* Effect.promise(() => o3.wait(frame => frame.id === 2))).kind, "answer")
    p8.ask(3, "P8")
    assert.equal((yield* Effect.promise(() => p8.wait(frame => frame.id === 3))).kind, "answer")
    yield* Effect.promise(() => o2.connection.close())
    yield* Effect.promise(() => o3.connection.close())
    yield* Effect.promise(() => p8.connection.close())
  }), () => {}, async () => { if (held) { entered.resolve(); await release.promise; settled = true } }, true)
})


test("trusted opening inspection is source-bound, validates the point, and dies with its connection", async () => {
  await scenario((area, _count, _reads, _origins, connections) => Effect.gen(function* () {
    yield* installed(area)
    yield* installed(area, nestedPlugin)
    yield* area.allow(nestedPlugin, [{ contribution: `${nestedPlugin}/panel`, target, object: "every", lasts: "always" }], ann)
    const signal = new AbortController()
    let first: OpeningOwner | undefined
    let second: OpeningOwner | undefined
    const opening = { place: boundPlace, contribution: `${plugin}/send`, target, input: { projectId: "P7" },
      signal: signal.signal, current: () => !signal.signal.aborted, onRevoked: () => {} }
    const publicArea = areaConnection({ run: Effect.runPromise, connections, area: "team" })
    const a = yield* Effect.promise(() => publicArea.connect(ann, () => {}, withTestOpening({ openInstance: opening }, (owner) => { first = owner })))
    const b = yield* Effect.promise(() => publicArea.connect(ann, () => {}, withTestOpening({ openInstance: opening }, (owner) => { second = owner })))
    assert.ok(first !== undefined && second !== undefined)
    assert.notEqual(first, second)
    const shown = yield* first.inspectChildren(nestedPlace, { entryId: "latest" })
    assert.equal(shown.length, 1)
    assert.deepEqual(shown[0]?.input, { entry: "latest" })
    const child = yield* first.openChild(nestedPlace, { entryId: "latest" }, `${nestedPlugin}/panel`)
    const sibling = yield* second.openChild(nestedPlace, { entryId: "latest" }, `${nestedPlugin}/panel`)
    assert.equal(child.presentation.contribution, `${nestedPlugin}/panel`)
    assert.equal("from" in child.presentation, false)
    assert.deepEqual(child.input, { entry: "latest" })
    assert.notEqual(child, sibling)
    assert.equal((yield* child.call(target, { projectId: "P7" }, [])).value, 1)
    yield* Effect.promise(child.close)
    assert.equal(child.current(), false)
    assert.equal(child.signal.aborted, true)
    assert.equal(sibling.signal.aborted, false)
    assert.equal(sibling.current(), true)
    assert.equal((yield* Effect.flip(child.call(target, { projectId: "P7" }, []))).code, "unavailable")
    assert.equal((yield* sibling.call(target, { projectId: "P7" }, [])).value, 2)
    // Revoking the parent target grant does not close its opening or transfer it to the child.
    yield* area.allow(plugin, [{ contribution: `${plugin}/send`, target, object: "every", lasts: "always" }], ann)
    const parentPermissions = yield* area.permissions(plugin, ann)
    yield* area.revoke(plugin, parentPermissions.grants.map(({ id }) => id), ann)
    signal.abort()
    assert.equal(sibling.current(), true)
    assert.equal((yield* sibling.call(target, { projectId: "P7" }, [])).value, 3)
    const wrongPoint = yield* Effect.flip(first.inspectChildren("foreign/plugin/point", {}))
    assert.ok(wrongPoint instanceof HostError)
    assert.equal(wrongPoint.code, "unavailable")
    const wrongInput = yield* Effect.flip(first.inspectChildren(nestedPlace, { entryId: 7 }))
    assert.ok(wrongInput instanceof HostError)
    assert.equal(wrongInput.code, "bad-value")
    yield* Effect.promise(a.close)
    assert.equal(first.connectionOpen(), false)
    assert.equal(second.connectionOpen(), true)
    const closedFirst = yield* Effect.flip(first.inspectChildren(nestedPlace, { entryId: "latest" }))
    assert.ok(closedFirst instanceof HostError)
    assert.equal(closedFirst.code, "unavailable")
    assert.equal((yield* second.inspectChildren(nestedPlace, { entryId: "latest" })).length, 1)
    const record = (yield* area.list()).find((entry) => entry.plugin === plugin)
    assert.ok(record !== undefined)
    yield* area.disable(record.plugin, record.revision, ann)
    const disabledParent = yield* Effect.flip(second.inspectChildren(nestedPlace, { entryId: "latest" }))
    assert.ok(disabledParent instanceof CallFailed)
    assert.equal(disabledParent.code, "unavailable")
    assert.equal(sibling.current(), false)
    yield* Effect.promise(b.close)
  }), () => {}, undefined, true)
})


test("a held child call cannot deliver after its own close while its sibling stays usable", { timeout: 10000 }, async () => {
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let calls = 0, physicallySettled = false
  try {
    await scenario((area, _count, _reads, _origins, connections) => Effect.gen(function* () {
      yield* installed(area)
      yield* installed(area, nestedPlugin)
      yield* area.allow(nestedPlugin, [{ contribution: `${nestedPlugin}/panel`, target, object: "every", lasts: "always" }], ann)
      const signal = new AbortController()
      let owner: OpeningOwner | undefined
      const connection = yield* connections.open({
        area: "team", by: ann, send: () => {},
        display: { openInstance: {
          place: boundPlace, contribution: `${plugin}/send`, target, input: { projectId: "P7" }, signal: signal.signal,
          current: () => !signal.signal.aborted, onRevoked: () => {},
        } },
        owned: (value) => { owner = value },
      })
      assert.ok(owner !== undefined)
      const child = yield* owner.openChild(nestedPlace, { entryId: "first" }, `${nestedPlugin}/panel`)
      const sibling = yield* owner.openChild(nestedPlace, { entryId: "second" }, `${nestedPlugin}/panel`)
      const flight = yield* Effect.forkChild(child.call(target, { projectId: "P7" }, []))
      yield* Effect.promise(() => entered.promise)
      let closed = false
      const closing = child.close().then(() => { closed = true })
      assert.equal(child.current(), false)
      assert.equal((yield* Effect.flip(child.call(target, { projectId: "P7" }, []))).code, "unavailable")
      assert.equal((yield* sibling.call(target, { projectId: "P7" }, [])).value, 2)
      yield* Effect.yieldNow
      assert.equal(closed, false, "child owner cannot settle while its real call is held")
      release.resolve()
      yield* Effect.promise(() => closing)
      assert.equal(physicallySettled, true)
      assert.equal(Exit.isFailure(yield* Fiber.await(flight)), true)
      yield* Effect.promise(sibling.close)
      yield* Effect.promise(connection.close)
    }), () => {}, async () => {
      if (++calls === 1) { entered.resolve(); await release.promise; physicallySettled = true }
    }, true)
  } finally { release.resolve() }
})

test("a timed out child remains physically owned until its held call settles", { timeout: 20000 }, async () => {
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let calls = 0, physicallySettled = false
  try {
    await scenario((area, _count, _reads, _origins, connections) => Effect.gen(function* () {
      yield* installed(area)
      yield* installed(area, nestedPlugin)
      yield* area.allow(nestedPlugin, [{ contribution: `${nestedPlugin}/panel`, target, object: "every", lasts: "always" }], ann)
      const signal = new AbortController()
      let owner: OpeningOwner | undefined
      const connection = yield* connections.open({
        area: "team", by: ann, send: () => {},
        display: { openInstance: {
          place: boundPlace, contribution: `${plugin}/send`, target, input: { projectId: "P7" }, signal: signal.signal,
          current: () => !signal.signal.aborted, onRevoked: () => {},
        } },
        owned: (value) => { owner = value },
      })
      assert.ok(owner !== undefined)
      const child = yield* owner.openChild(nestedPlace, { entryId: "first" }, `${nestedPlugin}/panel`)
      const sibling = yield* owner.openChild(nestedPlace, { entryId: "second" }, `${nestedPlugin}/panel`)
      const flight = yield* Effect.forkChild(child.call(target, { projectId: "P7" }, []))
      yield* Effect.promise(() => entered.promise)
      const timedOut = yield* Effect.flip(Fiber.join(flight))
      assert.ok(timedOut instanceof CallFailed)
      assert.equal(timedOut.code, "timeout")
      assert.equal(physicallySettled, false)
      let closed = false
      const closing = child.close().then(() => { closed = true })
      assert.equal(child.current(), false)
      assert.equal((yield* Effect.flip(child.call(target, { projectId: "P7" }, []))).code, "unavailable")
      assert.equal((yield* sibling.call(target, { projectId: "P7" }, [])).value, 2)
      yield* Effect.yieldNow
      assert.equal(closed, false, "child owner cannot settle while its real call is held")
      release.resolve()
      yield* Effect.promise(() => closing)
      assert.equal(physicallySettled, true)
      assert.equal(Exit.isFailure(yield* Fiber.await(flight)), true)
      yield* Effect.promise(sibling.close)
      yield* Effect.promise(connection.close)
    }), () => {}, async () => {
      if (++calls === 1) { entered.resolve(); await release.promise; physicallySettled = true }
    }, true)
  } finally { release.resolve() }
})
