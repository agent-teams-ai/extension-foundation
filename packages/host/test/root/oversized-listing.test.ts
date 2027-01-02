import assert from "node:assert/strict"
import test from "node:test"
import type { Json, Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { CapabilityOrigin } from "../../src/features/access/contracts/capabilities.ts"
import type { AreaCommands } from "../../src/features/commands/contracts/commands.ts"
import { HostError } from "../../src/features/commands/contracts/host-error.ts"
import type { AuthorizedItem, ViewCommands } from "../../src/features/commands/contracts/view.ts"
import type { Connections } from "../../src/features/connections/contracts/connections.ts"
import { FRAME_LIMIT } from "../../src/features/connections/domain/messages.ts"
import type { AssetDelivery } from "../../src/features/connections/index.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { manifestFor, manifestText, packageBytes } from "../features/packages/support.ts"
import { ann, memoryFiles, nativeInputs } from "./host-support.ts"

const target = "app/mail/send"
/** Each title stays under the review-fact bound (65,536 characters), so every package passes admission. */
const titleBytes = 60 * 1024
const plugins = ["big/a", "big/b", "big/c", "big/d", "big/e", "big/f", "big/g", "big/h", "big/i", "big/j",
  "big/k", "big/l", "big/m", "big/n", "big/o", "big/p", "big/q", "big/r", "big/s", "big/t"] as const
const hugeTitleBytes = 220 * 1024
const reference = "00000000-0000-0000-0000-000000000000"
const sizeOf = (plugin: string): number => plugin.startsWith("huge/") ? hugeTitleBytes : titleBytes
const titleOf = (plugin: string): string => plugin.padEnd(sizeOf(plugin), "~")
const manifestOf = (plugin: string): Partial<Manifest> => ({
  id: plugin, title: plugin, needs: [{ id: target, contract: "send-v1" }],
  contributes: [{ id: `${plugin}/send`, action: "add", target: "host/commands", fields: { title: titleOf(plugin), run: target }, uses: [{ id: target }] }],
  opens: { places: [], items: [], operations: [], events: [] }, files: [], state: [], settings: [],
})
const archiveOf = (plugin: string): Uint8Array => packageBytes({ files: {}, manifest: manifestOf(plugin) })
/** The actual encoded bytes of one manifest, as the package reader sees it. */
const manifestBytes = (plugin: string): number => new TextEncoder().encode(manifestText(manifestFor({}, manifestOf(plugin)))).byteLength

interface Frame { readonly kind: string; readonly id?: number; readonly code?: string; readonly retry?: string; readonly value?: Json }

const scenario = async <A, E>(body: (area: AreaCommands & ViewCommands, connections: Connections<AssetDelivery>) => Effect.Effect<A, E>): Promise<A> => {
  const origins: CapabilityOrigin[] = []
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("composition failed")
  const input = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": createMemoryStorage() },
    files: { "extension-foundation/host/files": memoryFiles() },
    capabilities: { "extension-foundation/host/application-capabilities": {
      list: () => [{ id: target, contract: "send-v1", effect: "change" as const, input: { type: "object" }, output: { type: "integer" } }],
      run: async (_target: string, _input: Json, origin: CapabilityOrigin) => { origins.push(origin); return 1 },
    } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => archiveOf(source.slice(4)) }] },
    networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": createMemoryHistory() },
    secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
  }
  return Effect.runPromise(Effect.gen(function* () {
    const { commands, connections } = yield* HostRoots
    const area = yield* commands.area("team")
    const value = yield* body(area, connections)
    yield* commands.close
    return value
  }).pipe(Effect.provide(prepared.prepared.layer(HostRoots, { inputs: input }))))
}

const access = { connection: undefined, current: () => true }
const installed = (area: AreaCommands, plugin: string) =>
  Effect.flatMap(area.preview(`mem:${plugin}`, ann, access), preview => area.install(preview.preview, ann, "fresh", access))

test("an oversized atomic listing is a typed refusal: no partial state and the same connection keeps working", async () => {
  for (const plugin of plugins) assert.ok(manifestBytes(plugin) < 262_144, `${plugin} manifest stays under the 256 KiB reader bound`)
  await scenario((area, connections) => Effect.gen(function* () {
    for (const plugin of plugins) yield* installed(area, plugin)
    const listing = yield* area.viewItems("host/commands", ann)
    assert.equal(listing.length, plugins.length)
    assert.deepEqual(listing.map((entry: AuthorizedItem) => entry.fields.title), plugins.map(titleOf))
    const envelope = JSON.stringify({ kind: "value", id: 2, value: listing.map(({ source: _source, ...description }: AuthorizedItem) => ({
      ...description, from: { reference },
    })) })
    const oversizedBytes = new TextEncoder().encode(envelope).byteLength
    assert.ok(oversizedBytes > FRAME_LIMIT, `the combined listing is ${oversizedBytes} bytes, over the ${FRAME_LIMIT} frame limit`)
    const titlesAlone = new TextEncoder().encode(JSON.stringify(listing.map((entry: AuthorizedItem) => entry.fields.title))).byteLength
    assert.ok(titlesAlone > FRAME_LIMIT, `the titles alone are ${titlesAlone} bytes, over the frame limit by themselves`)

    const frames: Frame[] = []
    let notify = () => {}
    const waitFor = async (predicate: (frame: Frame) => boolean): Promise<Frame> => {
      for (;;) {
        const found = frames.find(predicate)
        if (found !== undefined) return found
        await new Promise<void>(resolve => { notify = resolve })
      }
    }
    const connection = yield* connections.open({ area: "team", by: ann, send: (text) => { frames.push(JSON.parse(text) as Frame); notify() } })
    connection.receive(JSON.stringify({ kind: "hello", format: 1 }))
    yield* Effect.promise(() => waitFor(frame => frame.kind === "ready"))

    // A small listing on the same connection succeeds first, so a stale attachment can be checked after the refusal.
    connection.receive(JSON.stringify({ kind: "watch", id: 1, topic: { part: "plugins" } }))
    const small = yield* Effect.promise(() => waitFor(frame => frame.kind === "value" && frame.id === 1))
    assert.equal((small.value as unknown[]).length, plugins.length)

    const before = frames.length
    connection.receive(JSON.stringify({ kind: "watch", id: 2, topic: { part: "commands" } }))
    const refused = yield* Effect.promise(() => waitFor(frame => frame.id === 2))
    assert.deepEqual(refused, { kind: "refused", id: 2, code: "too-large", retry: "never" })
    yield* Effect.promise(() => new Promise(resolve => setTimeout(resolve, 25)))
    assert.deepEqual(frames.slice(before), [refused], "no listing content, reference or partial replacement reaches the client")

    // The refused watch is finished: a later Host change sends nothing more for that id.
    const count = frames.length
    yield* installed(area, "small/s")
    yield* Effect.promise(() => new Promise(resolve => setTimeout(resolve, 25)))
    assert.equal(frames.slice(count).some(frame => frame.id === 2), false)
    assert.equal(frames.slice(count).some(frame => frame.kind === "value" && frame.id === 1), true, "the earlier small watch is still live")

    // A new small watch on the same connection works: the connection was never closed or invalidated.
    connection.receive(JSON.stringify({ kind: "watch", id: 3, topic: { part: "plugins" } }))
    const fresh = yield* Effect.promise(() => waitFor(frame => frame.kind === "value" && frame.id === 3))
    assert.equal((fresh.value as unknown[]).length, plugins.length + 1)
    yield* Effect.promise(() => connection.close())
  }))
})

test("a 220 KiB title is refused at preview by the review-fact bound, before any listing exists", async () => {
  assert.ok(manifestBytes("huge/a") < 262_144, "the manifest itself still fits the package reader")
  await scenario((area) => Effect.gen(function* () {
    const preview = yield* Effect.flip(area.preview("mem:huge/a", ann, access))
    assert.ok(preview instanceof HostError)
    assert.equal(preview.code, "invalid-review")
    assert.deepEqual(yield* area.list(), [])
    assert.deepEqual(yield* area.viewItems("host/commands", ann), [])
  }))
})
