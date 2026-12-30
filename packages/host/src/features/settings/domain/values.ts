import { canonicalJson } from "@extension-foundation/core"
import type { Json, ManifestSetting } from "@extension-foundation/core"
import { Type } from "typebox"
import type { Static } from "typebox"
import { Compile } from "typebox/compile"
import { Value } from "typebox/value"

export const secretLength = 10_000
const closed = { additionalProperties: false }
const record = Type.Object(
  {
    values: Type.Record(Type.String(), Type.Unsafe<Json>({}), closed),
    reuse: Type.Optional(Type.Object({ operation: Type.String(), source: Type.String(), archiveRevision: Type.Number(), sourceRevision: Type.Number() }, closed)),
    pending: Type.Optional(Type.Object({ id: Type.String(), refs: Type.Array(Type.String()) }, closed)),
    retired: Type.Optional(Type.Array(Type.Object({ ref: Type.String(), settled: Type.Boolean() }, closed))),
    closed: Type.Optional(Type.Boolean()),
    secrets: Type.Record(Type.String(), Type.Object({ ref: Type.String(), sendTo: Type.Array(Type.String()) }, closed), closed),
  },
  closed,
)

/** What one owner, a person or everyone, has stored for one plugin. A secret is only a reference. */
export type SettingsRecord = Static<typeof record>
export const emptyRecord: SettingsRecord = { values: {}, secrets: {} }
export const parseRecord = (value: Json): SettingsRecord | undefined => (Value.Check(record, value) ? value : undefined)

interface Reader {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}

/** The person whose own settings the subject reads; an agent without one and a service have none. */
export function personOf({ kind, id, for: person }: Reader): string | undefined {
  if (kind === "person") {
    return `person:${id}`
  }
  return kind === "agent" && person !== undefined ? `person:${person}` : undefined
}

export const ownerOf = (setting: ManifestSetting, reader: Reader): string | undefined =>
  setting.for === "everyone" ? "everyone" : personOf(reader)

/** Own entries only: a setting may be named like a property of every object. */
export const entryOf = <T>(entries: { readonly [name: string]: T }, name: string): T | undefined =>
  new Map(Object.entries(entries)).get(name)

/** A detached copy of a value that matches the schema of the setting; `undefined` if it does not. */
export function fitting(setting: ManifestSetting, value: Json | undefined): Json | undefined {
  if (setting.kind !== "value" || value === undefined) {
    return undefined
  }
  let copy: Json
  try {
    copy = JSON.parse(canonicalJson(value)) as Json
  } catch {
    return undefined
  }
  return Compile(setting.schema).Check(copy) ? copy : undefined
}

export function frozen<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.values(value).forEach(frozen)
    Object.freeze(value)
  }
  return value
}
