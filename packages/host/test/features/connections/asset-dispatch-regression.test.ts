import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { AssetDelivery } from "../../../src/features/connections/index.ts"
import type { AuthorizedItem } from "../../../src/features/commands/contracts/view.ts"
import { sourceReferences } from "../../../src/features/connections/composition/sources.ts"
import { harness, idlePage } from "./session-support.ts"

const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "views/main.js", fileDigest: `sha256:${"2".repeat(64)}`, size: 1 }
const request = { kind: "asset", id: 1, from: { reference: "issued" }, view: 0, part: "web" }

test("a revoked source cannot dispatch a queued asset frame", { timeout: 3000 }, async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let reads = 0, closed = 0, sent = 0
    const dispatched = Promise.withResolvers<"dispatched">()
    const sources = sourceReferences()
    const item: AuthorizedItem = { source: { area: "test", plugin: "a/p", contribution: "a/p/view", revocation: 0,
      installationId: "i", generationId: "g", executionId: "e" }, id: "a/p/view", contribution: "a/p/view",
      plugin: "a/p", version: "1.0.0", digest: "digest", pluginTitle: "A", fields: {}, uses: [], views: [] }
    const reference = sources.project("place", [item])[0]!.from.reference
    const assets: AssetDelivery = {
      acquire: () => ({ read: async () => {
        reads += 1
        const bytes = new Uint8Array(1), buffer = bytes.buffer
        Object.defineProperty(bytes, "buffer", { get: () => {
          queueMicrotask(() => sources.project("place", []))
          return buffer
        } })
        return bytes
      }, close: async () => { closed += 1 } }),
      sendFrame: async () => { sent += 1; dispatched.resolve("dispatched") },
      onRetired: () => () => {},
    }
    const page = { ...idlePage(), assetFile: () => Effect.succeed({ ...file, size: 1 }), sourceCurrent: sources.current }
    const client = yield* harness(page, () => {}, assets)
    yield* client.hello
    client.receive({ ...request, from: { reference } })
    const outcome = yield* Effect.promise(() => Promise.race([
      Effect.runPromise(client.next), dispatched.promise,
    ]))
    assert.notEqual(outcome, "dispatched")
    assert.equal(typeof outcome === "object" && outcome.kind, "refused")
    assert.equal(reads, 1)
    assert.equal(sent, 0)
    assert.equal(closed, 1)
  })))
})
