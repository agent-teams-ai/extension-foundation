import { Type } from "typebox"
import { Value } from "typebox/value"
import { reportEffects, reportProblem } from "../authoring/index.ts"
import type { Report } from "./types.ts"

const maximumText = 200

const closed = { additionalProperties: false }
const name = Type.String({ maxLength: maximumText })
const schema = Type.Record(Type.String(), Type.Unknown())
const exported = { id: name, path: Type.Array(name, { minItems: 1, maxItems: 2 }) }
const placed = { ...exported, input: schema, placeKind: name, fields: Type.Array(Type.Enum(["title", "icon", "at", "path"])) }

// These variants are exactly what the probe emits. In particular, only operation names can become action calls in examples.
const found = Type.Union([
  Type.Object({ ...placed, kind: Type.Literal("place"),
    allow: Type.Optional(Type.Array(Type.Enum(["before", "after", "around", "instead"]))) }, closed),
  Type.Object({ ...placed, kind: Type.Literal("item"), allow: Type.Array(Type.Enum(["change", "replace"])) }, closed),
  Type.Object({ ...exported, kind: Type.Literal("operation"), input: schema, output: schema,
    object: Type.Optional(Type.Union([Type.Literal("none"), Type.Array(name, { minItems: 1 })])),
    allow: Type.Array(Type.Enum(["handle", "collect", "check", "wrap", "observe", "replace"])) }, closed),
  Type.Object({ ...exported, kind: Type.Literal("event"), input: schema,
    object: Type.Optional(Type.Object({ type: Type.Optional(name), id: Type.Array(name), revision: Type.Optional(name) }, closed)) }, closed),
  Type.Object({ ...exported, kind: Type.Literal("state"), input: Type.Optional(schema), output: schema }, closed),
  Type.Object({ ...exported, kind: Type.Literal("capability"), input: schema, output: schema,
    effect: Type.Enum(["read", "change", "send", "run"]),
    object: Type.Optional(Type.Object({ type: name, id: Type.Array(name) }, closed)),
    only: Type.Optional(Type.Object({ schema, required: Type.Boolean() }, closed)) }, closed),
  Type.Object({ ...exported, kind: Type.Literal("component"), input: schema }, closed),
])

const report = Type.Object({
  effects: reportEffects,
  problems: Type.Array(reportProblem),
  found: Type.Array(found),
  cut: Type.Boolean(),
}, closed)

/** The imported code shares the process of the probe, so what it printed is checked before it is used. */
export const isReport = (value: unknown): value is Report => Value.Check(report, value)

const isText = (key: string): boolean => ["title", "description", "default", "examples"].includes(key)

const cut = (value: unknown, key: string): unknown => {
  if (typeof value === "string") return isText(key) ? value.slice(0, maximumText) : value
  if (Array.isArray(value)) return value.map((entry) => cut(entry, key))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([word, entry]) => [word, cut(entry, word)]))
}

/** Texts of a package are data: long ones are cut. */
export const shortened = <T>(value: T): T => cut(value, "") as T
