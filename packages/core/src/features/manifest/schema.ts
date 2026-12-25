import { Type } from "typebox"
import type { TSchema } from "typebox"
import type { Json, JsonSchema } from "./types.ts"

const closed = { additionalProperties: false }
const text = Type.String()
const list = <T extends TSchema>(item: T) => Type.Array(item)
const optional = <T extends TSchema>(item: T) => Type.Optional(item)
const json = Type.Unsafe<Json>({})
const jsonSchema = Type.Unsafe<JsonSchema>({})
const fields = Type.Record(Type.String(), json)
const raised = Type.Union([Type.Literal("change"), Type.Literal("send"), Type.Literal("run")])
const action = Type.Union([
  Type.Literal("add"), Type.Literal("change"), Type.Literal("check"), Type.Literal("wrap"),
  Type.Literal("replace"), Type.Literal("observe"), Type.Literal("handle"),
])
const audience = Type.Union([Type.Literal("person"), Type.Literal("everyone")])
const settingRef = Type.Object({ setting: text }, closed)
const target = Type.Union([text, settingRef])
const needUse = Type.Object({
  id: text,
  on: optional(Type.Union([Type.Record(Type.String(), target), Type.Literal("every")])),
  optional: optional(Type.Literal(true)),
  why: optional(text),
  only: optional(json),
}, closed)
const need = Type.Object({ id: text, contract: text, optional: optional(Type.Literal(true)) }, closed)
const named = { id: text, renamedFrom: optional(list(text)) }
const object = Type.Object({ type: optional(text), id: list(text), revision: optional(text) }, closed)
const view = Type.Object({
  web: text, shared: optional(text), style: optional(text), react: optional(text), html: Type.Boolean(),
  styles: Type.Union([Type.Literal("shared"), Type.Literal("own"), Type.Literal("frame")]),
})
const contribution = Type.Object({
  id: text, action, target: text, fields, uses: list(needUse),
  file: optional(text), views: optional(list(view)), input: optional(Type.Record(Type.String(), text)),
})
const place = Type.Object({ ...named, kind: text, input: jsonSchema })
const item = Type.Object({ ...named, place: text, allow: list(Type.Union([Type.Literal("change"), Type.Literal("replace")])) })
const operation = Type.Object({
  ...named, input: jsonSchema, output: jsonSchema,
  allow: list(Type.Union([Type.Literal("handle"), Type.Literal("check"), Type.Literal("wrap"), Type.Literal("observe"), Type.Literal("replace")])),
  uses: list(needUse),
  object: optional(text),
  readOnly: optional(Type.Literal(true)),
  long: optional(Type.Literal(true)),
  raise: optional(Type.Object({ effect: optional(raised), importance: optional(Type.Literal("important")) })),
  onWrapError: optional(Type.Literal("stop")),
})
const event = Type.Object({ ...named, data: jsonSchema, object: optional(object) })
const state = Type.Object({
  ...named, key: optional(jsonSchema), value: jsonSchema, initial: json,
  keep: Type.Union([Type.Literal("always"), Type.Literal("session")]),
  for: Type.Union([Type.Literal("person"), Type.Literal("object"), Type.Literal("everyone")]),
  object: optional(object), allow: list(Type.Literal("read")),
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
  environment: list(text),
  files: list(Type.Object({
    path: text, digest: text, size: Type.Number(),
    purpose: Type.Union([Type.Literal("logic"), Type.Literal("view"), Type.Literal("style"), Type.Literal("asset")]),
  })),
  critical: optional(list(text)),
})
