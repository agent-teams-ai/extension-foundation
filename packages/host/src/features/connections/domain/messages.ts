import type { Json } from "@extension-foundation/core"
import { canonicalJson } from "@extension-foundation/core"
import { Type } from "typebox"
import type { TProperties, Static } from "typebox"
import { Value } from "typebox/value"

const closed = { additionalProperties: false }
const text = Type.String({ minLength: 1, maxLength: 200 })
const strings = Type.Array(text, { maxItems: 200 })
const positive = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER })
const json = Type.Unsafe<Json>({})
const object = Type.Object({ type: text, id: Type.Array(text, { maxItems: 32 }) }, closed)
const open = Type.Array(object, { maxItems: 200 })
const from = Type.Object({ reference: text }, closed)
const owner = Type.Union([Type.Literal("person"), Type.Literal("everyone")])
const revision = Type.Union([positive, Type.Literal("absent")])
const expected = Type.Union([
  Type.Object({ installationId: text, installationRevision: positive, revision, owner: Type.Literal("everyone") }, closed),
  Type.Object({ installationId: text, installationRevision: positive, revision, owner: Type.Literal("person"), sharedRevision: revision }, closed),
])
const scope = Type.Union([object, Type.Literal("every")])
const everyone = Type.Optional(Type.Literal(true))
const edit = Type.Object({ expected, values: Type.Record(Type.String(), json), shown: Type.Optional(Type.Record(Type.String(), Type.Array(Type.String(), { maxItems: 200 }))) }, closed)
const allowed = Type.Object({ contribution: text, target: text, object: scope, lasts: Type.Union([Type.Literal("session"), Type.Literal("always")]), everyone }, closed)
const pluginRevision = { plugin: text, revision: positive }
const action = <const K extends string, P extends TProperties>(command: K, args: P) =>
  Type.Object({ kind: Type.Literal("ask"), id: positive, command: Type.Literal(command), args: Type.Object(args, closed) }, closed)

const historyFilter = Type.Object({ plugin: Type.Optional(text), object: Type.Optional(object),
  before: Type.Optional(Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })),
  cursor: Type.Optional(Type.Object({ scope: text, at: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }), id: text }, closed)),
}, closed)
const ask = Type.Union([
  action("preview", { source: Type.String({ minLength: 1, maxLength: 4096 }) }),
  action("install", { preview: text, choice: Type.Union([Type.Literal("fresh"), Type.Literal("reuse"), Type.Literal("delete")]) }),
  action("update", { preview: text }),
  action("previewRollback", { plugin: text }),
  action("rollback", { preview: text, data: Type.Union([Type.Literal("keep"), Type.Literal("before-update")]) }),
  action("previewRemoval", { plugin: text }),
  action("remove", { preview: text, choice: Type.Union([Type.Literal("keep"), Type.Literal("delete")]) }),
  action("operation", { plugin: text, operation: text }),
  action("history", { filter: historyFilter, limit: Type.Integer({ minimum: 1, maximum: 1000 }) }),
  action("enable", pluginRevision), action("disable", pluginRevision),
  action("inspectChoice", { target: text, contribution: Type.Optional(text) }),
  action("chooseReviewed", { expected: Type.Object({ target: text, contribution: Type.Optional(text), selected: Type.Optional(text), revision: Type.Integer({ minimum: 0 }), slots: Type.Array(Type.Object({ plugin: text, condition: text, installationId: text, generationId: text, headRevision: text, digest: text }, closed), { minItems: 1, maxItems: 3 }) }, closed) }),
  action("choose", { target: text, contribution: Type.Optional(text) }),
  action("order", { target: text, contributions: strings }),
  action("answer", { question: Type.Object({ id: text, revision: positive }, closed), answer: Type.Union([Type.Literal("once"), Type.Literal("session"), Type.Literal("always"), Type.Literal("no"), Type.Literal("closed")]), wider: Type.Optional(Type.Object({ object: Type.Optional(scope), everyone }, closed)) }),
  action("allow", { plugin: text, grants: Type.Array(allowed, { maxItems: 200 }) }),
  action("revoke", { plugin: text, grants: strings }),
  action("trust", { plugin: text, on: Type.Boolean(), everyone }),
  action("saveSettings", { plugin: text, edit }),
  action("callFrom", { from, target: text, input: json, open }),
  action("runPrepared", { prepared: Type.Object({ prepared: Type.String({ maxLength: 1048576 }) }, closed), open }),
  action("arrange", { place: text, hidden: strings, order: strings }),
])
const topic = Type.Union([
  Type.Object({ part: Type.Union([Type.Literal("plugins"), Type.Literal("questions"), Type.Literal("commands")]) }, closed),
  Type.Object({ part: Type.Literal("permissions"), plugin: text }, closed),
  Type.Object({ part: Type.Literal("settings"), plugin: text, owner }, closed),
  Type.Object({ part: Type.Literal("place"), place: text }, closed),
  Type.Object({ part: Type.Literal("state"), from, state: text, key: Type.Optional(json) }, closed),
])
const message = Type.Union([
  Type.Object({ kind: Type.Literal("hello"), format: Type.Integer() }, closed),
  Type.Object({ kind: Type.Literal("watch"), id: positive, topic }, closed), ask,
  Type.Object({ kind: Type.Literal("asset"), id: positive, from,
    view: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
    part: Type.Union([Type.Literal("web"), Type.Literal("style")]) }, closed),
  Type.Object({ kind: Type.Literal("asset-ack"), id: positive,
    offset: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }) }, closed),
  Type.Object({ kind: Type.Literal("stop"), id: positive }, closed),
])
const prepared = Type.Object({ from: Type.Object({ reference: text, plugin: text, version: text, contribution: text }, closed), target: text, input: json }, closed)

export type Incoming = Static<typeof message>
export type Ask = Static<typeof ask>
export type Watched = Static<typeof topic>
export type AssetRequest = Extract<Incoming, { readonly kind: "asset" }>
export const FRAME_LIMIT = 1048576
export const encodedSize = (frame: string): number => new TextEncoder().encode(frame).byteLength

/** JSON is inert: these validators never compile or evaluate a supplied schema. */
export function parseMessage(frame: string): Incoming | undefined {
  if (frame.length > FRAME_LIMIT || encodedSize(frame) > FRAME_LIMIT || /[\uD800-\uDFFF]/u.test(frame)) {return undefined}
  try {
    const value: unknown = JSON.parse(frame)
    if (!Value.Check(message, value)) {return undefined}
    canonicalJson(value)
    return value
  } catch { return undefined }
}

export function parsePrepared(frame: string): Static<typeof prepared> | undefined {
  try {
    const value: unknown = JSON.parse(frame)
    if (!Value.Check(prepared, value)) {return undefined}
    canonicalJson(value)
    return value
  } catch { return undefined }
}
