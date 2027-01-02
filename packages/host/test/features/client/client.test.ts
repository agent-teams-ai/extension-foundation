import { JSDOM } from "jsdom"
import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import { createPluginClient } from "../../../src/client/index.ts"
import type { ClientError, ViewItem } from "../../../src/client/index.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import { FakeTimer, lastAsk, MemoryTransport, watchOf } from "./transport.ts"

const testDocument = new JSDOM("<!doctype html><html><head></head><body></body></html>").window.document
const ui = {
  root: testDocument, styles: testDocument.head, overlay: testDocument.body,
  place: (): never => { throw new Error("unused") },
  open: (): never => { throw new Error("unused") },
  theme: { read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {} },
}
const item: ViewItem = {
  id: "acme/plugin/tab", contribution: "acme/plugin/tab", plugin: "acme/plugin", version: "1.0.0", digest: "sha256:aa", pluginTitle: "A",
  fields: { title: "A", run: "acme/plugin/save" }, uses: ["acme/plugin/save", "acme/plugin/count"], views: [], from: { reference: "source-a" },
}
const wire = (value: object): Json => JSON.parse(JSON.stringify(value)) as Json

test("a topic has one frozen stable projection and reuses its remote watch across page switches", async t => {
  const transport = new MemoryTransport(), timer = new FakeTimer(), opened = transport.opened()
  const client = createPluginClient({ transport, timer })
  t.after(client.close)
  const peer = await opened, source = client.place("acme/plugin/tabs")
  assert.equal(source, client.place("acme/plugin/tabs"))
  const one = source.watch(() => {}), two = source.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const value = source.read()
  assert.ok(value !== undefined && Object.isFrozen(value) && Object.isFrozen(value[0]))
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  assert.equal(source.read(), value)
  one(); two(); timer.advance(3000)
  const three = source.watch(() => {})
  assert.equal(peer.messages.filter(message => message.kind === "watch").length, 1)
  three(); timer.advance(4999)
  assert.equal(peer.messages.filter(message => message.kind === "stop").length, 0)
  timer.advance(1)
  assert.equal(peer.messages.filter(message => message.kind === "stop").length, 1)
  assert.equal(source.read(), undefined)
})

test("disconnect hides protected values, reconnects watched topics and never replays an uncertain call", async t => {
  const transport = new MemoryTransport(), timer = new FakeTimer(), opened = transport.opened()
  const client = createPluginClient({ transport, timer }); t.after(client.close)
  const old = await opened
  client.plugins.watch(() => {}); client.questions.watch(() => {}); client.place("acme/plugin/tabs").watch(() => {})
  old.deliver({ kind: "value", id: watchOf(old, "plugins").id, value: [] })
  const failed = assert.rejects(client.do.callFrom({ from: item.from, target: "acme/plugin/save", input: {}, open: [] }), error =>
    error instanceof CallError && error.code === "failed" && error.retry === "never" && error.detail !== undefined)
  old.disconnect()
  assert.equal(client.plugins.read(), undefined); assert.equal(client.status.read(), "connecting")
  await failed
  const next = transport.opened(); timer.advance(999); assert.equal(transport.peers.length, 1); timer.advance(1)
  const fresh = await next
  assert.equal(fresh.messages.filter(message => message.kind === "watch").length, 3)
  assert.equal(fresh.messages.filter(message => message.kind === "ask").length, 0)
  old.deliver({ kind: "value", id: watchOf(old, "plugins").id, value: ["old-secret"] })
  assert.equal(client.plugins.read(), undefined)
  const current = client.do.disable({ plugin: "acme/plugin", revision: 2 }), id = lastAsk(fresh).id
  old.deliver({ kind: "answer", id, value: { stale: true } })
  fresh.deliver({ kind: "refused", id, code: "gone", retry: "never", detail: { revision: 2 } })
  await assert.rejects(current, error => error instanceof HostError && error.code === "gone" && error.retry === "never")
})

test("listener failure is named and isolated; removal during delivery prevents the later callback", async t => {
  const transport = new MemoryTransport(), opened = transport.opened(), errors: ClientError[] = []
  const client = createPluginClient({ transport, timer: new FakeTimer(), reportError: error => { errors.push(error) } }); t.after(client.close)
  const peer = await opened, source = client.plugins
  let removed = 0, remove = () => {}
  source.watch(() => { remove(); throw new Error("broken listener") })
  remove = source.watch(() => { removed++ })
  const delivered = new Promise<void>(resolve => { source.watch(resolve) })
  peer.deliver({ kind: "value", id: watchOf(peer, "plugins").id, value: [] })
  await delivered
  assert.equal(removed, 0)
  assert.equal(errors.length, 1)
  assert.match(errors[0]!.subscription, /client\/.*plugins/)
})

test("a view owns its two watches and one call; closing it immediately stops exactly those flights", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const shown = place.read()![0]!, view = client.view(shown, {}, ui)
  const a = view.ctx.state({ id: "acme/plugin/count", initial: 7 }), b = view.ctx.state({ id: "acme/plugin/count", initial: 7 }, "b")
  assert.equal(a.read(), 7)
  a.watch(() => {}); b.watch(() => {})
  const pending = assert.rejects(view.ctx.call({ op: "acme/plugin/save" }, {}), error => error instanceof CallError && error.code === "cancelled")
  const ask = lastAsk(peer)
  const prepared = view.ctx.prepare({ op: "acme/plugin/save" }, {})
  assert.equal(JSON.parse(prepared.prepared).from.contribution, "acme/plugin/tab")
  view.close(); view.close()
  assert.equal(peer.messages.filter(message => message.kind === "stop").length, 3)
  peer.deliver({ kind: "answer", id: ask.id, value: "late" })
  await pending
  await assert.rejects(view.ctx.call({ op: "acme/plugin/save" }, {}), error => error instanceof CallError && error.code === "unavailable")
})

test("a source removed or reinstalled with identical bytes cannot authorize an old view", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  const id = watchOf(peer, "place").id
  peer.deliver({ kind: "value", id, value: wire([item]) })
  const previous = place.read()![0]!, view = client.view(previous, {}, ui)
  peer.deliver({ kind: "value", id, value: wire([{ ...item, from: { reference: "source-new" } }]) })
  assert.equal(view.ctx.signal.aborted, true)
  await assert.rejects(client.run(previous, {}), error => error instanceof CallError && error.code === "unavailable")
  assert.equal(peer.messages.filter(message => message.kind === "ask").length, 0)
  const fresh = client.view(place.read()![0]!, {}, ui); fresh.close()
})

test("two mounts reading one source own distinct watch scopes", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const first = client.view(place.read()![0]!, {}, ui), second = client.view(place.read()![0]!, {}, ui)
  const a = first.ctx.state({ id: "acme/plugin/count", initial: 0 }), b = second.ctx.state({ id: "acme/plugin/count", initial: 0 })
  a.watch(() => {}); b.watch(() => {})
  const watches = peer.messages.filter(message => message.kind === "watch" && message.topic.part === "state")
  assert.equal(watches.length, 2)
  first.close()
  assert.equal(peer.messages.filter(message => message.kind === "stop").length, 1)
  if (watches[1]?.kind !== "watch") assert.fail("second watch")
  peer.deliver({ kind: "value", id: watches[1].id, value: { value: null } })
  assert.equal(b.read(), null)
  second.close()
  assert.equal(peer.messages.filter(message => message.kind === "stop").length, 2)
})

test("an unchanged source remains callable when a sibling item changes", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  const id = watchOf(peer, "place").id
  peer.deliver({ kind: "value", id, value: wire([item]) })
  const view = client.view(place.read()![0]!, {}, ui)
  peer.deliver({ kind: "value", id, value: wire([item, { ...item, id: "other", from: { reference: "other" } }]) })
  assert.equal(view.ctx.signal.aborted, false)
  const call = view.ctx.call({ op: "acme/plugin/save" }, {})
  peer.deliver({ kind: "answer", id: lastAsk(peer).id, value: "done" })
  assert.equal(await call, "done")
  view.close()
})

test("a view disconnected during a mutation reports uncertainty, never a retryable cancellation", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const view = client.view(place.read()![0]!, {}, ui)
  const uncertain = assert.rejects(view.ctx.call({ op: "acme/plugin/save" }, {}), error =>
    error instanceof CallError && error.code === "failed" && error.retry === "never")
  peer.disconnect()
  assert.equal(place.read(), undefined)
  await uncertain
})

test("answer keeps the displayed revision and changes no state until the Host publishes it", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened
  client.questions.watch(() => {})
  const id = watchOf(peer, "questions").id
  peer.deliver({ kind: "value", id, value: { items: [], limited: [] } })
  const shown = client.questions.read()
  const answer = client.do.answer({ question: { id: "q", revision: 7 }, answer: "always" })
  const request = lastAsk(peer)
  assert.equal(request.command, "answer")
  assert.deepEqual(request.args, { question: { id: "q", revision: 7 }, answer: "always" })
  assert.equal(client.questions.read(), shown)
  peer.deliver({ kind: "refused", id: request.id, code: "gone", retry: "never" })
  await assert.rejects(answer, error => error instanceof HostError && error.code === "gone")
  assert.equal(client.questions.read(), shown)
  peer.deliver({ kind: "value", id, value: { items: [], limited: ["new"] } })
  assert.notEqual(client.questions.read(), shown)
})

test("unsupported format, terminal diagnostic and explicit close never reconnect", async () => {
  for (const frame of [{ kind: "refused-format", format: 1 }, { kind: "refused", id: 0, code: "bad-message", retry: "never" }] as const) {
    const transport = new MemoryTransport(), timer = new FakeTimer(), opened = transport.opened()
    const client = createPluginClient({ transport, timer }), peer = await opened
    peer.raw(JSON.stringify(frame))
    assert.equal(client.status.read(), frame.kind === "refused-format" ? "refused-format" : "closed")
    timer.advance(100_000); assert.equal(transport.peers.length, 1); assert.equal(timer.count(), 0)
    client.close()
  }
})

test("view snapshots pair fresh authorized values with hints and discard the old attachment on disconnect", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const view = client.view(place.read()![0]!, {}, ui)
  const state = view.ctx.state({ id: "acme/plugin/count", initial: { text: "initial" } })
  assert.equal(state.snapshot().drafts, undefined)
  state.watch(() => {})
  const id = watchOf(peer, "state").id
  peer.deliver({ kind: "value", id, value: { value: { text: "fresh" }, drafts: [{ field: "/text", match: "host-match" }] } })
  const snapshot = state.snapshot()
  assert.deepEqual(snapshot, { value: { text: "fresh" }, drafts: [{ field: "/text", match: "host-match" }] })
  assert.equal(state.read(), snapshot.value)
  peer.deliver({ kind: "value", id, value: { value: { text: "fresh" }, drafts: [] } })
  assert.deepEqual(state.snapshot().drafts, [])
  peer.deliver({ kind: "refused", id, code: "denied", retry: "never" })
  assert.deepEqual(state.snapshot().drafts, [], "revocation is not an initial/offline suspension")
  peer.disconnect()
  assert.throws(() => state.snapshot(), error => error instanceof CallError && error.code === "unavailable")
})

test("a state refusal before its first value still notifies a draft consumer to discard", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() }); t.after(client.close)
  const peer = await opened, place = client.place("acme/plugin/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: wire([item]) })
  const state = client.view(place.read()![0]!, {}, ui).ctx.state({ id: "acme/plugin/count", initial: "initial" })
  assert.equal(state.snapshot().drafts, undefined)
  const invalidated = new Promise<void>(resolve => { state.watch(resolve) })
  peer.deliver({ kind: "refused", id: watchOf(peer, "state").id, code: "denied", retry: "never" })
  await invalidated
  assert.deepEqual(state.snapshot(), { value: "initial", drafts: [] })
})

test("malformed wire item fields revoke source admission without sending a command", async t => {
  const transport = new MemoryTransport(), timer = new FakeTimer(), opened = transport.opened()
  const client = createPluginClient({ transport, timer })
  t.after(client.close)
  const peer = await opened, source = client.place("acme/plugin/tabs")
  const unwatch = source.watch(() => {})
  t.after(unwatch)
  const id = watchOf(peer, "place").id
  const malformed: readonly object[] = [
    { from: { reference: 4 } }, { uses: ["acme/plugin/save", 4] },
    { views: [{ web: "view.js", styles: "unknown", html: false }] },
    { input: { title: 4 } }, { settings: [] }, { form: [] }, { hidden: "yes" },
  ]
  for (const fields of malformed) {
    peer.deliver({ kind: "value", id, value: wire([item]) })
    peer.deliver({ kind: "value", id, value: wire([{ ...item, ...fields }]) })
    await assert.rejects(client.run(item, {}), error => error instanceof CallError && error.code === "unavailable")
  }
  assert.equal(peer.messages.filter(message => message.kind === "ask").length, 0)
})
