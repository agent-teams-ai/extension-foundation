import { Type } from "typebox"
import type { TSchema } from "typebox"
import type { Json, JsonSchema } from "./types.ts"

const closed = { additionalProperties: false }
const text = Type.String()
const list = <T extends TSchema>(item: T) => Type.Array(item)
const optional = <T extends TSchema>(item: T) => Type.Optional(item)
const json = Type.Unsafe<Json>({})
const jsonSchema = Type.Unsafe<JsonSchema>({})
// A record key with a line break would not match the default key pattern and would pass unchecked.
const record = <T extends TSchema>(value: T) => Type.Record(Type.String(), value, closed)
const fields = record(json)
const raised = Type.Union([Type.Literal("change"), Type.Literal("send"), Type.Literal("run")])
const action = Type.Union([
  Type.Literal("add"), Type.Literal("change"), Type.Literal("collect"), Type.Literal("check"), Type.Literal("wrap"),
  Type.Literal("replace"), Type.Literal("observe"), Type.Literal("handle"),
])
const audience = Type.Union([Type.Literal("person"), Type.Literal("everyone")])
const settingRef = Type.Object({ setting: text }, closed)
const target = Type.Union([text, settingRef])
const needUse = Type.Object({
  id: text,
  on: optional(Type.Union([record(target), Type.Literal("every")])),
  optional: optional(Type.Literal(true)),
  why: optional(text),
  only: optional(json),
}, closed)
const need = Type.Object({ id: text, contract: text, optional: optional(Type.Literal(true)) }, closed)
const named = { id: text, renamedFrom: optional(list(text)) }
const object = Type.Object({ type: optional(text), id: list(text), revision: optional(text) }, closed)
const view = Type.Object({
  components: optional(Type.Array(text, { minItems: 1, uniqueItems: true })),
  web: text, shared: optional(text), style: optional(text), react: optional(text), html: Type.Boolean(),
  styles: Type.Union([Type.Literal("shared"), Type.Literal("own"), Type.Literal("frame")]),
})
const contribution = Type.Object({
  id: text, action, target: text, fields, uses: list(needUse),
  file: optional(text), views: optional(list(view)), input: optional(record(text)),
})
const way = Type.Union([Type.Literal("before"), Type.Literal("after"), Type.Literal("around"), Type.Literal("instead")])
const opened = { ...named, exportName: text }
const placed = { kind: text, input: jsonSchema, at: optional(Type.Array(way, { minItems: 1, maxItems: 4, uniqueItems: true })) }
const place = Type.Object({ ...opened, ...placed })
const item = Type.Object({ ...opened, ...placed, place: text, allow: list(Type.Union([Type.Literal("change"), Type.Literal("replace")])) })
/** TypeBox shape of one captured dependency edge in a public owner contract. */
export type ManifestContractDependencySchema = Type.TObject<{
  path: Type.TArray<Type.TString>
  version: Type.TOptional<Type.TString>
  digest: Type.TOptional<Type.TString>
  absent: Type.TOptional<Type.TLiteral<true>>
}>
const contractDependency: ManifestContractDependencySchema = Type.Object({
  path: Type.Array(Type.String({ minLength: 1, maxLength: 214 }), { minItems: 2, maxItems: 16 }),
  version: optional(Type.String({ minLength: 1, maxLength: 128 })),
  digest: optional(Type.String({ pattern: "^sha256:[a-f0-9]{64}$" })),
  absent: optional(Type.Literal(true)),
}, closed)
/** TypeBox shape of one external owner reference in the manifest. */
export type ManifestContractReferenceSchema = Type.TObject<{
  id: Type.TString
  kind: Type.TUnion<[Type.TLiteral<"operation">, Type.TLiteral<"capability">, Type.TLiteral<"state">]>
  package: Type.TString
  version: Type.TString
  entry: Type.TString
  path: Type.TArray<Type.TString>
  digest: Type.TString
  closure: Type.TArray<ManifestContractDependencySchema>
}>
const contractReference: ManifestContractReferenceSchema = Type.Object({
  id: Type.String({ minLength: 1, maxLength: 200 }),
  kind: Type.Union([Type.Literal("operation"), Type.Literal("capability"), Type.Literal("state")]),
  package: Type.String({ minLength: 1, maxLength: 214 }), version: Type.String({ minLength: 1, maxLength: 128 }),
  entry: Type.String({ minLength: 1, maxLength: 256 }),
  path: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), { minItems: 1, maxItems: 2 }),
  digest: Type.String({ pattern: "^sha256:[a-f0-9]{64}$" }),
  closure: Type.Array<ManifestContractDependencySchema>(contractDependency, { maxItems: 256 }),
}, closed)
const operation = Type.Object({
  ...opened, input: jsonSchema, output: jsonSchema,
  allow: Type.Union([list(Type.Union([Type.Literal("handle"), Type.Literal("check"), Type.Literal("wrap"), Type.Literal("observe"), Type.Literal("replace")])), Type.Tuple([Type.Literal("collect")])]),
  uses: list(needUse),
  contractReferences: optional(Type.Object({ format: Type.Literal(1), entries: Type.Array(Type.Union([
    contractReference, Type.Object({ id: Type.String({ minLength: 1, maxLength: 200 }), kind: Type.Literal("operation"), local: Type.Literal(true) }, closed),
    Type.Object({ id: Type.Literal("host/settings"), kind: Type.Literal("settings"), local: Type.Literal(true) }, closed),
  ]), { maxItems: 1000 }) }, closed)),
  object: optional(Type.Union([Type.Literal("none"), Type.Array(text, { minItems: 1 })])),
  readOnly: optional(Type.Literal(true)),
  long: optional(Type.Literal(true)),
  raise: optional(Type.Object({ effect: optional(raised), importance: optional(Type.Literal("important")) })),
  onWrapError: optional(Type.Literal("stop")),
})
const event = Type.Object({ ...opened, data: jsonSchema, object: optional(object) })
const state = Type.Object({
  ...named, exportName: optional(text), key: optional(jsonSchema), value: jsonSchema, initial: json,
  keep: Type.Union([Type.Literal("always"), Type.Literal("session")]),
  for: Type.Union([Type.Literal("person"), Type.Literal("object"), Type.Literal("everyone")]),
  object: optional(object), allow: list(Type.Literal("read")),
  steps: optional(list(Type.Object({ name: text, file: text, oneWay: optional(Type.Literal(true)) }, closed))),
})
const setting = Type.Union([
  Type.Object({ kind: Type.Literal("secret"), name: text, title: text, sendTo: list(target), for: audience }, closed),
  Type.Object({ kind: Type.Literal("value"), name: text, title: text, schema: jsonSchema, default: json, for: audience }, closed),
])

export const manifestSchema = Type.Object({
  format: Type.Literal(1),
  id: text,
  version: text,
  title: text,
  icon: optional(text),
  publisher: optional(text),
  builtWith: text,
  contributes: list(contribution),
  needs: list(need),
  opens: Type.Object({ places: list(place), items: list(item), operations: list(operation), events: list(event) }),
  requires: list(Type.Object({ plugin: text, range: text, contributions: list(text), optional: Type.Boolean() })),
  state: list(state),
  settings: list(setting),
  publicSettings: optional(Type.Object({ format: Type.Literal(1), fields: list(Type.Union([
    Type.Object({ kind: Type.Literal("secret"), name: text }, closed),
    Type.Object({ kind: Type.Literal("value"), name: text, schema: jsonSchema }, closed),
  ])) }, closed)),
  environment: list(text),
  files: list(Type.Object({
    path: text, digest: text, size: Type.Integer({ minimum: 0 }),
    purpose: Type.Union([Type.Literal("logic"), Type.Literal("view"), Type.Literal("style"), Type.Literal("asset")]),
  })),
  critical: optional(list(text)),
})
