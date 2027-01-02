import assert from "node:assert/strict"
import test from "node:test"
import { canonicalJson } from "@extension-foundation/core"
import { Deferred, Effect, Fiber, Queue } from "effect"
import type { ClaimFacet, Connection } from "../../../src/features/connections/index.ts"
import type { ServerMessage } from "../../../src/features/connections/contracts/messages.ts"
import { described, neighbours, prepareFeature, Roots } from "./module-support.ts"

const channel = () => {
  const messages = Queue.unbounded<ServerMessage>()
  return Effect.map(messages, (queue) => ({
    send: (text: string): void => { Queue.offerUnsafe(queue, JSON.parse(text) as ServerMessage) }, next: Queue.take(queue),
  }))
}
const receive = (connection: Connection, message: object): void => connection.receive(JSON.stringify(message))

test("claim facet requires explicit owner opt-in and closes with its connection", async () => {
  const fake = neighbours()
  const prepared = await prepareFeature(Effect.succeed(fake.dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    const by = { kind: "person" as const, id: "alice" }
    const writer = yield* channel()
    const captured: { facet?: ClaimFacet } = {}
    const claimScope = { packageDigest: `sha256:${"1".repeat(64)}`, contribution: "a/plugin/page", view: 0, part: "web" as const }
    const denied = yield* Effect.exit(feature.open({ area: "work", by, send: writer.send, display: { claimScope, claims: value => { captured.facet = value } } }))
    assert.equal(denied._tag, "Failure")
    assert.equal(captured.facet, undefined)
    const assets = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const unscoped = yield* Effect.exit(feature.open({ area: "work", by, send: writer.send, display: { assets, claims: value => { captured.facet = value } } }))
    assert.equal(unscoped._tag, "Failure")
    assert.equal(captured.facet, undefined)
    const connection = yield* feature.open({ area: "work", by, send: writer.send, display: { assets, claimScope, claims: value => { captured.facet = value } } })
    assert.ok(captured.facet)
    assert.deepEqual(Object.keys(connection).sort(), ["close", "receive"])
    yield* Effect.promise(connection.close)
    const getClosedFacet = (): ClaimFacet | undefined => captured.facet
    const closedFacet = getClosedFacet()
    assert.ok(closedFacet)
    yield* Effect.promise(() => assert.rejects(closedFacet.issue({ from: { reference: "missing" }, view: 0, part: "web" })))
    const failed: { facet?: ClaimFacet } = {}
    const refused = yield* Effect.exit(feature.open({ area: "work", by, send: writer.send, display: { assets, claimScope, claims: value => {
      failed.facet = value
      throw new Error("test callback failed")
    } } }))
    assert.equal(refused._tag, "Failure")
    assert.ok(failed.facet)
    const failedFacet = failed.facet
    yield* Effect.promise(() => assert.rejects(failedFacet.issue({ from: { reference: "missing" }, view: 0, part: "web" })))
  }), prepared.prepared.layer(Roots)))
})

test("trusted claim scope follows the resolved source and is detached before use", async () => {
  const fake = neighbours()
  let checks = 0, digest = `sha256:${"1".repeat(64)}`
  const area = { ...fake.area, assetFile: () => Effect.sync(() => { checks++; return {
    packageDigest: digest, path: "view.js", fileDigest: `sha256:${"2".repeat(64)}`, size: 1,
  } }) }
  const dependencies = { ...fake.dependencies, commands: { ...fake.dependencies.commands, area: () => Effect.succeed(area) } }
  const prepared = await prepareFeature(Effect.succeed(dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    const writer = yield* channel()
    const captured: { facet?: ClaimFacet } = {}
    const assets = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const scope: { packageDigest: string; contribution: string; view: number; part: "web" | "style" } = {
      packageDigest: digest, contribution: "a/plugin/page", view: 0, part: "web",
    }
    const connection = yield* feature.open({
      area: "work", by: { kind: "person", id: "alice" }, send: writer.send,
      display: { assets, claimScope: scope, claims: facet => { captured.facet = facet } },
    })
    scope.contribution = "other/plugin/page"
    receive(connection, { kind: "hello", format: 1 }); yield* writer.next
    receive(connection, { kind: "watch", id: 1, topic: { part: "place", place: "page" } })
    const shown = yield* writer.next
    assert.equal(shown.kind, "value")
    if (shown.kind !== "value") throw new Error("missing projection")
    const match = /"reference":"([^"]+)"/u.exec(JSON.stringify(shown.value))
    assert.ok(match?.[1]); assert.ok(captured.facet)
    const facet = captured.facet, from = { reference: match[1] }
    yield* Effect.promise(() => assert.rejects(facet.issue({ from, view: 1, part: "web" })))
    yield* Effect.promise(() => assert.rejects(facet.issue({ from, view: 0, part: "style" })))
    assert.equal(checks, 0)
    const { claim } = yield* Effect.promise(() => facet.issue({ from, view: 0, part: "web" }))
    assert.equal(checks, 1)
    digest = `sha256:${"3".repeat(64)}`
    yield* Effect.promise(() => assert.rejects(facet.consume(claim, assets)))
    assert.equal(checks, 2)
    yield* Effect.promise(connection.close)
  }), prepared.prepared.layer(Roots)))
})

test("the native module authenticates each attachment and resolves prepared calls through its own reference", async () => {
  const fake = neighbours()
  const prepared = await prepareFeature(Effect.succeed(fake.dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    const first = yield* channel()
    const second = yield* channel()
    const alice = yield* feature.open({ area: "work", by: { kind: "person", id: "alice" }, send: first.send })
    const bob = yield* feature.open({ area: "work", by: { kind: "person", id: "bob" }, send: second.send })
    receive(alice, { kind: "hello", format: 1 }); yield* first.next
    receive(bob, { kind: "hello", format: 1 }); yield* second.next
    receive(alice, { kind: "watch", id: 1, topic: { part: "place", place: "page" } })
    const shown = yield* first.next
    assert.equal(shown.kind, "value")
    if (shown.kind !== "value") return
    const rendered = JSON.stringify(shown.value)
    assert.equal(rendered.includes('"source"'), false)
    const reference = /"reference":"([^"]+)"/u.exec(rendered)?.[1]
    assert.ok(reference)
    const item = { ...described, from: { reference } }
    receive(alice, { kind: "stop", id: 1 })
    receive(alice, { kind: "stop", id: 1 })
    const preparedText = canonicalJson({ from: { ...item.from, plugin: item.plugin, version: item.version, contribution: item.contribution }, target: "a/plugin/run", input: { accepted: true } })
    receive(alice, { kind: "ask", id: 2, command: "runPrepared", args: { prepared: { prepared: preparedText }, open: [] } })
    assert.deepEqual(yield* first.next, { kind: "answer", id: 2, value: { accepted: true } })
    receive(alice, { kind: "ask", id: 3, command: "callFrom", args: { from: item.from, target: "a/plugin/run", input: null, open: [] } })
    assert.equal((yield* first.next).kind, "answer")
    receive(bob, { kind: "ask", id: 1, command: "runPrepared", args: { prepared: { prepared: preparedText }, open: [] } })
    assert.deepEqual(yield* second.next, { kind: "refused", id: 1, code: "unavailable", retry: "later" })
    receive(alice, { kind: "ask", id: 4, command: "runPrepared", args: { prepared: { prepared: canonicalJson({ from: { ...item.from, plugin: "other/plugin", version: described.version, contribution: described.contribution }, target: "a/plugin/run", input: null }) }, open: [] } })
    assert.equal((yield* first.next).kind, "refused")
    assert.deepEqual(fake.calls, ["alice", "alice"])
    yield* Effect.promise(alice.close)
    yield* Effect.promise(bob.close)
  }), prepared.prepared.layer(Roots)))
  assert.equal(fake.subscriptions(), 0)
})

test("a failing neighbour and interrupted native construction retain no acquired resources", async () => {
  let released = 0
  const failed = await prepareFeature(Effect.acquireRelease(Effect.void, () => Effect.sync(() => { released += 1 })).pipe(Effect.andThen(Effect.fail(new Error("unavailable"))), Effect.scoped))
  assert.equal(failed.status, "prepared")
  if (failed.status === "prepared") assert.equal((await Effect.runPromiseExit(Effect.provide(Roots, failed.prepared.layer(Roots))))._tag, "Failure")
  assert.equal(released, 1)
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const blocked = Effect.acquireRelease(Deferred.succeed(entered, undefined), () => Effect.sync(() => { released += 1 })).pipe(Effect.andThen(Effect.never), Effect.scoped)
    const pending = yield* Effect.promise(() => prepareFeature(blocked))
    assert.equal(pending.status, "prepared")
    if (pending.status !== "prepared") return
    const fiber = yield* Effect.forkChild(Effect.provide(Roots, pending.prepared.layer(Roots)))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(fiber)
  })))
  assert.equal(released, 2)
})

test("two authenticated people receive only their own questions, permissions, settings and state", async () => {
  const fake = neighbours()
  const prepared = await prepareFeature(Effect.succeed(fake.dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    for (const [person, other] of [["alice", "bob"], ["bob", "alice"]] as const) {
      const wire = yield* channel()
      const connection = yield* feature.open({ area: "work", by: { kind: "person", id: person }, send: wire.send })
      receive(connection, { kind: "hello", format: 1 }); yield* wire.next
      let id = 0
      for (const topic of [{ part: "questions" }, { part: "permissions", plugin: "a/plugin" }, { part: "settings", plugin: "a/plugin", owner: "person" }]) {
        id += 1
        receive(connection, { kind: "watch", id, topic })
        const frame = JSON.stringify(yield* wire.next)
        assert.equal(frame.includes(person), true)
        assert.equal(frame.includes(other), false)
      }
      receive(connection, { kind: "watch", id: 4, topic: { part: "place", place: "page" } })
      const rendered = JSON.stringify(yield* wire.next)
      const reference = /"reference":"([^"]+)"/u.exec(rendered)?.[1]
      assert.ok(reference)
      receive(connection, { kind: "watch", id: 5, topic: { part: "state", from: { reference }, state: "a/plugin/state" } })
      const frame = JSON.stringify(yield* wire.next)
      assert.equal(frame.includes(person), true)
      assert.equal(frame.includes(other), false)
      yield* Effect.promise(connection.close)
    }
  }), prepared.prepared.layer(Roots)))
  assert.equal(fake.subscriptions(), 0)
})

test("raw place frames omit settings metadata for a source without host/settings", async () => {
  const fake = neighbours()
  assert.equal(described.uses.includes("host/settings"), false)
  const prepared = await prepareFeature(Effect.succeed(fake.dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const raw = yield* Queue.unbounded<string>()
    const { feature } = yield* Roots
    const connection = yield* feature.open({ area: "work", by: { kind: "person", id: "private-person" }, send: (text) => { Queue.offerUnsafe(raw, text) } })
    receive(connection, { kind: "hello", format: 1 }); yield* Queue.take(raw)
    for (const [id, topic] of [[1, { part: "commands" }], [2, { part: "place", place: "page" }]] as const) {
      receive(connection, { kind: "watch", id, topic })
      const frame = yield* Queue.take(raw)
      assert.equal(JSON.parse(frame).kind, "value")
      assert.equal(frame.includes('"settings"'), false)
      assert.equal(frame.includes("private-person"), false)
      assert.equal(frame.includes('"source"'), false)
    }
    yield* Effect.promise(connection.close)
  }), prepared.prepared.layer(Roots)))
  assert.equal(fake.subscriptions(), 0)
})

test("ordinary draft policy is a copied trusted connection input, never a page argument", async () => {
  const fake = neighbours()
  const fields = [{ plugin: "a/plugin", state: "a/plugin/state", field: "/text" }]
  const seen: unknown[] = []
  const area = { ...fake.area, watchState: (_from: Parameters<typeof fake.area.watchState>[0], wanted: Parameters<typeof fake.area.watchState>[1], _by: Parameters<typeof fake.area.watchState>[2], observer: Parameters<typeof fake.area.watchState>[3]) => Effect.sync(() => {
    seen.push(wanted.ordinaryDraftFields)
    observer.value({ text: "authorized" }, [])
  }) }
  const dependencies = { ...fake.dependencies, commands: { ...fake.dependencies.commands, area: () => Effect.succeed(area) } }
  const prepared = await prepareFeature(Effect.succeed(dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    const wire = yield* channel()
    const connection = yield* feature.open({ area: "work", by: { kind: "person", id: "alice" }, send: wire.send, display: { ordinaryDraftFields: fields } })
    fields[0]!.field = "/mutated"
    receive(connection, { kind: "hello", format: 1 }); yield* wire.next
    receive(connection, { kind: "watch", id: 1, topic: { part: "commands" } })
    const shown = yield* wire.next
    assert.equal(shown.kind, "value")
    const reference = /"reference":"([^"]+)"/u.exec(JSON.stringify(shown))?.[1]
    assert.ok(reference)
    receive(connection, { kind: "watch", id: 2, topic: { part: "state", from: { reference }, state: "a/plugin/state" } })
    assert.deepEqual(yield* wire.next, { kind: "value", id: 2, value: { value: { text: "authorized" }, drafts: [] } })
    assert.deepEqual(seen, [[{ plugin: "a/plugin", state: "a/plugin/state", field: "/text" }]])
    yield* Effect.promise(connection.close)
  }), prepared.prepared.layer(Roots)))
})

test("partially acquired child subscriptions unwind on failure and interruption while the parent stays open", { timeout: 10000 }, async () => {
  for (const mode of ["failure", "interrupt"] as const) {
    const fake = neighbours()
    const entered = Promise.withResolvers<void>()
    let subscriptions = 0
    const changes = () => Effect.acquireRelease(Effect.sync(() => { subscriptions += 1; entered.resolve() }),
      () => Effect.sync(() => { subscriptions -= 1 }))
    const area = { ...fake.area, openView: () => Effect.succeed(described), changes,
      nestedItems: () => Effect.succeed({ items: [{ item: described, input: {}, sourceCurrent: () => true }], parentCurrent: () => true }) }
    const dependencies = { ...fake.dependencies, commands: { ...fake.dependencies.commands, area: () => Effect.succeed(area) },
      grants: { ...fake.dependencies.grants, changes: () => mode === "failure" ? Effect.die("test-subscription-failure") : Effect.never } }
    const prepared = await prepareFeature(Effect.succeed(dependencies))
    assert.equal(prepared.status, "prepared")
    if (prepared.status !== "prepared") throw new Error("prepare failed")
    await Effect.runPromise(Effect.provide(Effect.gen(function* () {
      const { feature } = yield* Roots
      const signal = new AbortController()
      let owner: import("../../../src/features/connections/contracts/connections.ts").OpeningOwner | undefined
      const connection = yield* feature.open({
        area: "work", by: { kind: "person", id: "alice" }, send: () => {},
        display: { openInstance: {
          place: "a/plugin/point", contribution: described.contribution, target: "a/plugin/run", input: {}, signal: signal.signal,
          current: () => !signal.signal.aborted, onRevoked: () => {},
        } },
        owned: (value) => { owner = value },
      })
      assert.ok(owner !== undefined)
      const child = yield* Effect.forkChild(owner.openChild("a/plugin/point", {}, described.contribution))
      yield* Effect.promise(() => entered.promise)
      if (mode === "interrupt") yield* Fiber.interrupt(child)
      else assert.equal((yield* Fiber.await(child))._tag, "Failure")
      assert.equal(subscriptions, 0)
      assert.equal(owner.connectionOpen(), true)
      yield* Effect.promise(connection.close)
    }), prepared.prepared.layer(Roots)))
  }
})

test("child claims retain exact source and wait for held verified reads on close", { timeout: 10000 }, async () => {
  const fake = neighbours()
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let closed = 0, frames = 0, seen: unknown
  const childItem = { ...described, source: { ...described.source, contribution: "other/plugin/panel", plugin: "other/plugin" }, contribution: "other/plugin/panel" }
  const area = { ...fake.area, openView: () => Effect.succeed(described),
    nestedItems: () => Effect.succeed({ items: [{ item: childItem, input: {}, sourceCurrent: () => true }], parentCurrent: () => true }),
    assetFile: (source: unknown, view: number, part: string) => Effect.sync(() => {
      seen = { source, view, part }
      return { packageDigest: `sha256:${"1".repeat(64)}`, path: "child.js", fileDigest: `sha256:${"2".repeat(64)}`, size: 1 }
    }) }
  const dependencies = { ...fake.dependencies, commands: { ...fake.dependencies.commands, area: () => Effect.succeed(area) } }
  const prepared = await prepareFeature(Effect.succeed(dependencies))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("prepare failed")
  try {
    await Effect.runPromise(Effect.provide(Effect.gen(function* () {
      const { feature } = yield* Roots
      const signal = new AbortController()
      let owner: import("../../../src/features/connections/contracts/connections.ts").OpeningOwner | undefined
      const assets = { acquire: () => ({ read: async () => { entered.resolve(); await release.promise; return new Uint8Array([1]) }, close: async () => { closed += 1 } }),
        sendFrame: async () => {}, onRetired: () => () => {} }
      const connection = yield* feature.open({
        area: "work", by: { kind: "person", id: "alice" }, send: () => {},
        display: { assets, openInstance: {
          place: "a/plugin/point", contribution: described.contribution, target: "a/plugin/run", input: {}, signal: signal.signal,
          current: () => !signal.signal.aborted, onRevoked: () => {},
        } },
        owned: (value) => { owner = value },
      })
      assert.ok(owner !== undefined)
      const child = yield* owner.openChild("a/plugin/point", {}, childItem.contribution)
      const receipt = yield* Effect.promise(() => child.assets.issue(0, "web"))
      assert.deepEqual(seen, { source: childItem.source, view: 0, part: "web" })
      const consuming = child.assets.consume(receipt.claim, { sendFrame: async () => { frames += 1 }, onRetired: () => () => {} })
      void consuming.catch(() => {})
      yield* Effect.promise(() => entered.promise)
      let settled = false
      const closing = child.close().then(() => { settled = true })
      yield* Effect.yieldNow
      assert.equal(child.current(), false)
      assert.equal(settled, false)
      release.resolve()
      yield* Effect.promise(() => closing)
      yield* Effect.promise(() => assert.rejects(consuming))
      assert.equal(closed, 1)
      assert.equal(frames, 0)
      yield* Effect.promise(() => assert.rejects(child.assets.issue(0, "web")))
      yield* Effect.promise(connection.close)
    }), prepared.prepared.layer(Roots)))
  } finally { release.resolve() }
})
