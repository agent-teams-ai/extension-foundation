import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Queue } from "effect"
import type { AssetDelivery } from "../../../src/features/connections/index.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { AuthorizedItem } from "../../../src/features/commands/contracts/view.ts"
import { sourceReferences } from "../../../src/features/connections/composition/sources.ts"
import { harness, idlePage } from "./session-support.ts"

const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "view.js", fileDigest: `sha256:${"2".repeat(64)}`, size: 1 }
const request = { from: { reference: "source" }, view: 0, part: "web" as const }

test("claim consumes once on a separate ACK stream and rechecks the source", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let current = true, reads = 0, released = 0
    const frames = yield* Queue.unbounded<{ kind: string; id: number; offset?: number }>()
    const page = { ...idlePage(), assetFile: () => current ? Effect.succeed(file) : Effect.fail(new HostError("unavailable")) }
    const delivery: AssetDelivery = {
      acquire: () => ({ read: async () => { reads++; return new Uint8Array([7]) }, close: async () => { released++ } }),
      sendFrame: async text => { Queue.offerUnsafe(frames, JSON.parse(text) as { kind: string; id: number; offset?: number }) },
      onRetired: () => () => {},
    }
    const session = yield* harness(page, () => {}, delivery)
    const facet = session.connection.claims
    assert.ok(facet)
    const issued = yield* Effect.promise(() => facet.issue(request))
    assert.equal(issued.size, file.size); assert.equal(issued.fileDigest, file.fileDigest)
    const { claim } = issued
    const done = facet.consume(claim, delivery)
    yield* Effect.promise(() => assert.rejects(facet.consume(claim, delivery)))
    const frame = yield* Queue.take(frames)
    assert.equal(frame.kind, "asset-frame")
    assert.equal(frame.offset, 0)
    facet.ack(claim, 0)
    assert.equal((yield* Queue.take(frames)).kind, "asset-complete")
    yield* Effect.promise(() => done)
    assert.equal(reads, 1); assert.equal(released, 1)
    yield* Effect.promise(() => assert.rejects(facet.consume(claim, delivery)))
    const { claim: stale } = yield* Effect.promise(() => facet.issue(request))
    current = false
    yield* Effect.promise(() => assert.rejects(facet.consume(stale, delivery), (error: unknown) =>
      error instanceof HostError && error.code === "unavailable"))
    assert.equal(reads, 1)
  })))
})

test("a verified file read refusal remains an expected typed denial", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let closed = 0
    const unavailable = new Error("test unavailable")
    const delivery: AssetDelivery = {
      acquire: () => ({ read: async () => { throw unavailable }, close: async () => { closed++ } }),
      sendFrame: async () => { throw new Error("unexpected frame") }, onRetired: () => () => {},
    }
    const session = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, delivery, error => error === unavailable)
    const facet = session.connection.claims
    assert.ok(facet)
    const { claim } = yield* Effect.promise(() => facet.issue(request))
    yield* Effect.promise(() => assert.rejects(facet.consume(claim, delivery), (error: unknown) =>
      error instanceof HostError && error.code === "unavailable" && error.retry === "later"))
    assert.equal(closed, 1)
  })))
})

test("claim snapshots validated request fields once before lookup", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const reads = { from: 0, reference: 0, view: 0, part: 0 }
    let observed = ""
    const from = { get reference() { return ++reads.reference === 1 ? "source" : "other" } }
    const input = {
      get from() { reads.from++; return from },
      get view() { return reads.view++ === 0 ? 0 : 1 },
      get part(): "web" | "style" { return reads.part++ === 0 ? "web" : "style" },
    }
    const delivery: AssetDelivery = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const page = { ...idlePage(), assetFile: (value: { from: { reference: string } }) => {
      observed = value.from.reference
      return Effect.succeed(file)
    } }
    const session = yield* harness(page, () => {}, delivery)
    const facet = session.connection.claims
    assert.ok(facet)
    yield* Effect.promise(() => facet.issue(input))
    assert.deepEqual(reads, { from: 1, reference: 1, view: 1, part: 1 })
    assert.equal(observed, "source")
  })))
})

test("claim failures redact adapter and cleanup details", async () => {
  for (const failed of ["read", "cleanup"] as const) {
    const secret = new Error(`private-${failed}-detail`)
    const result = await Effect.runPromise(Effect.exit(Effect.scoped(Effect.gen(function* () {
      const delivery: AssetDelivery = {
        acquire: () => ({
          read: async () => { throw secret },
          close: async () => { if (failed === "cleanup") { throw secret } },
        }),
        sendFrame: async () => { throw new Error("stop-before-ack") }, onRetired: () => () => {},
      }
      const session = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, delivery)
      const facet = session.connection.claims
      assert.ok(facet)
      const { claim } = yield* Effect.promise(() => facet.issue(request))
      yield* Effect.promise(() => assert.rejects(facet.consume(claim, delivery), (error: unknown) =>
        error instanceof Error && error.message === `asset-${failed}-failed` && error.cause === undefined &&
        !String(error.stack).includes(secret.message)))
    }))))
    // An actual cleanup failure remains debt at scope close.
    assert.equal(Exit.isFailure(result), failed === "cleanup")
  }
})

test("a claim cannot consume after its issued file size changes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let current = file, reads = 0
    const assets: AssetDelivery = { acquire: () => ({ read: async () => { reads++; return new Uint8Array() }, close: async () => {} }),
      sendFrame: async () => {}, onRetired: () => () => {} }
    const session = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(current) }, () => {}, assets)
    const facet = session.connection.claims
    assert.ok(facet)
    const issued = yield* Effect.promise(() => facet.issue(request))
    current = { ...file, size: 2 }
    yield* Effect.promise(() => assert.rejects(facet.consume(issued.claim, assets)))
    assert.equal(reads, 0)
  })))
})

test("closing a session fences claims before pending source lookup settles", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const held = Promise.withResolvers<typeof file>()
    const started = Promise.withResolvers<void>()
    const page = { ...idlePage(), assetFile: () => Effect.promise(() => { started.resolve(); return held.promise }) }
    const assets: AssetDelivery = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const session = yield* harness(page, () => {}, assets)
    const facet = session.connection.claims
    assert.ok(facet)
    const issued = facet.issue(request)
    void issued.catch(() => {})
    yield* Effect.promise(() => started.promise)
    const closed = session.connection.close()
    held.resolve(file)
    yield* Effect.promise(() => assert.rejects(issued))
    yield* Effect.promise(() => closed)
    yield* Effect.promise(() => assert.rejects(facet.issue(request)))
  })))
})

test("connections without the asset owner deny claim issuance", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const session = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) })
    assert.equal(session.connection.claims, undefined)
  })))
})

test("a source refusal preserves its typed after-grant retry", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const assets: AssetDelivery = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const denied = new HostError("denied", undefined, "denied", "after-grant")
    const session = yield* harness({ ...idlePage(), assetFile: () => Effect.fail(denied) }, () => {}, assets)
    const facet = session.connection.claims
    assert.ok(facet)
    yield* Effect.promise(() => assert.rejects(facet.issue(request), (error: unknown) =>
      error instanceof HostError && error.code === "denied" && error.retry === "after-grant"))
  })))
})

test("source revocation removes issued claims and the per-session budget is bounded", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let notify: (reference: string) => void = () => {}
    const page = { ...idlePage(), assetFile: () => Effect.succeed(file),
      onSourceRevoked: (listener: (reference: string) => void) => { notify = listener; return () => { notify = () => {} } } }
    const assets: AssetDelivery = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const session = yield* harness(page, () => {}, assets)
    const facet = session.connection.claims
    assert.ok(facet)
    const claims: string[] = []
    for (let index = 0; index < 32; index++) claims.push((yield* Effect.promise(() => facet.issue(request))).claim)
    yield* Effect.promise(() => assert.rejects(facet.issue(request), (error: unknown) =>
      error instanceof HostError && error.code === "limited" && error.retry === "later"))
    notify("source")
    yield* Effect.promise(() => assert.rejects(facet.consume(claims[0]!, assets)))
    const { claim: replacement } = yield* Effect.promise(() => facet.issue(request))
    facet.stop(replacement)
  })))
})

test("a real source replacement revokes claims and a token cannot cross connections", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const sources = sourceReferences()
    const item: AuthorizedItem = { source: { area: "test", plugin: "a/p", contribution: "a/p/view", revocation: 0,
      installationId: "i", generationId: "g", executionId: "e" }, id: "a/p/view", contribution: "a/p/view",
      plugin: "a/p", version: "1.0.0", digest: "digest", pluginTitle: "A", fields: {}, uses: [], views: [] }
    const shown = sources.project("place", [item])[0]!
    const page = { ...idlePage(), sourceCurrent: sources.current, onSourceRevoked: sources.onRevoked,
      assetFile: (input: { readonly from: { readonly reference: string } }) => Effect.as(sources.resolve(input.from.reference), file) }
    const assets: AssetDelivery = { acquire: () => undefined, sendFrame: async () => {}, onRetired: () => () => {} }
    const first = yield* harness(page, () => {}, assets)
    const other = yield* harness(page, () => {}, assets)
    const left = first.connection.claims, right = other.connection.claims
    assert.ok(left && right)
    const { claim: token } = yield* Effect.promise(() => left.issue({ ...request, from: shown.from }))
    yield* Effect.promise(() => assert.rejects(right.consume(token, assets)))
    sources.project("place", [])
    yield* Effect.promise(() => assert.rejects(left.consume(token, assets)))
  })))
})

test("connection close retains a dispatched frame until its ACK settles custody", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = Promise.withResolvers<void>()
    let released = 0, settled = false
    const assets: AssetDelivery = {
      acquire: () => ({ read: async () => new Uint8Array([7]), close: async () => { released++ } }),
      sendFrame: async () => { started.resolve() }, onRetired: () => () => {},
    }
    const session = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    const facet = session.connection.claims
    assert.ok(facet)
    const { claim } = yield* Effect.promise(() => facet.issue(request))
    const flight = facet.consume(claim, assets)
    const refused = assert.rejects(flight)
    yield* Effect.promise(() => started.promise)
    const closed = session.connection.close()
    void closed.then(() => { settled = true })
    yield* Effect.promise(() => Promise.resolve())
    assert.equal(settled, false)
    assert.equal(released, 0)
    facet.ack(claim, 0)
    yield* Effect.promise(() => refused)
    yield* Effect.promise(() => closed)
    assert.equal(released, 1)
  })))
})
