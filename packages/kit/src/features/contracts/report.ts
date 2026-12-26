import { Type } from "typebox"
import { Value } from "typebox/value"
import { describedKinds } from "./types.ts"
import type { Report } from "./types.ts"

const maximumText = 200

const name = Type.String({ maxLength: maximumText })
const schema = Type.Record(Type.String(), Type.Unknown())
// The words of `allow` are written into the example as code.
const action = Type.Enum(["handle", "check", "wrap", "observe", "replace", "change", "before", "after", "around", "instead"])

const found = Type.Object({
  id: name,
  kind: Type.Enum([...describedKinds]),
  path: Type.Array(name, { minItems: 1, maxItems: 2 }),
  input: Type.Optional(schema),
  output: Type.Optional(schema),
  effect: Type.Optional(Type.Enum(["read", "change", "send", "run"])),
  object: Type.Optional(Type.Unknown()),
  only: Type.Optional(Type.Unknown()),
  allow: Type.Optional(Type.Array(action)),
  placeKind: Type.Optional(name),
  fields: Type.Optional(Type.Array(name)),
}, { additionalProperties: false })

const report = Type.Object({
  effects: Type.Array(name),
  problems: Type.Array(Type.Object({ code: name, at: Type.String(), message: Type.String(), fix: Type.String() })),
  found: Type.Array(found),
  cut: Type.Boolean(),
})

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
